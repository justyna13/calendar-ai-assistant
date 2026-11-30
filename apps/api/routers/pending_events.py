from datetime import timezone
from google.auth.exceptions import RefreshError
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

from fastapi import APIRouter, Request, Depends, HTTPException
from sqlalchemy.orm import Session

from config.settings import settings
from database import get_db
from services.session_store import get_account_for_session
from services.token_crypto import decrypt_token
from models.pending_event import PendingEvent

router = APIRouter(prefix="/api/pending_events", tags=["pending_events"])

@router.post("/{draft_id}/confirm")
def confirm_pending_event(
    draft_id: int,
    request: Request,
    db: Session = Depends(get_db)
):
    account = get_account_for_session(
        request.cookies.get("session"),
        db
    )

    if account is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    draft = db.get(PendingEvent, draft_id)

    if draft is None:
        raise HTTPException(status_code=404, detail="Pending event not found")

    if draft.account_id != account.id:
        raise HTTPException(status_code=403, detail="You cannot confirm this event")

    if draft.status != "pending":
        raise HTTPException(status_code=409, detail="This event is no longer pending")

    credentials = Credentials(
        token=None,
        refresh_token=decrypt_token(account.refresh_token_encrypted),
        token_uri="https://oauth2.googleapis.com/token",
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret.get_secret_value(),
        scopes=account.granted_scopes
    )

    start_at = draft.start_at.replace(tzinfo=timezone.utc)
    end_at = draft.end_at.replace(tzinfo=timezone.utc)

    try:
        calendar = build(
            "calendar",
            "v3",
            credentials=credentials,
            cache_discovery=False
        )

        event_body = {
            "summary": draft.title,
            "start": {"dateTime": start_at.isoformat()},
            "end": {"dateTime": end_at.isoformat()},
        }

        if draft.description:
            event_body["description"] = draft.description
        if draft.location:
            event_body["location"] = draft.location

        created_event = (
            calendar.events()
            .insert(calendarId="primary", body=event_body)
            .execute()
        )
    except RefreshError as exc:
        raise HTTPException(
            status_code=502,
            detail="Google authorization could not be refreshed. Please sign in again."
        ) from exc
    except HttpError as exc:
        google_status = getattr(exc.resp, "status", None)
        if google_status == 403:
            detail = "Google Calendar access denied . Check the app's Calendar permissions."
        else:
            detail = "Google Calendar is temporarily unavailable."
        raise HTTPException(status_code=502, detail=detail)

    draft.google_event_id = created_event["id"]
    draft.status = "created"
    db.commit()
    db.refresh(draft)

    return {
        "status": draft.status,
        "google_event_id": draft.google_event_id,
    }