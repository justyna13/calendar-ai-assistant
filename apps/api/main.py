import os

from config.settings import settings

# Local development only: allow the OAuth callback over http://localhost.
if settings.google_redirect_uri.startswith(("http://localhost", "http://127.0.0.1")):
    os.environ.setdefault("OAUTHLIB_INSECURE_TRANSPORT", "1")
    os.environ.setdefault("OAUTHLIB_RELAX_TOKEN_SCOPE", "1")

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers import health, auth, calendar, chat, pending_events

from contextlib import asynccontextmanager

from database import Base, engine
from models import google_account, google_session, pending_event

@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield

app = FastAPI(lifespan=lifespan)
app.add_middleware(
    CORSMiddleware, 
    allow_origins=["http://localhost:3000"], 
    allow_methods=["GET", "POST"],
    allow_credentials=True,
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(calendar.router)
app.include_router(chat.router)
app.include_router(pending_events.router)