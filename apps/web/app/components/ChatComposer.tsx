"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { chatWithCalendar, confirmPendingEvent, type TChatReply } from "@/lib/api";

function formatDraftDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

type ChatComposerProps = {
  message: string;
  onMessageChange: (message: string) => void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
};

export default function ChatComposer({ message, onMessageChange, inputRef }: ChatComposerProps) {
  const [reply, setReply] = useState("");
  const [pendingEvent, setPendingEvent] = useState<TChatReply["pending_event"]>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState("");
  const resultsRef = useRef<HTMLDivElement>(null);

  const hasResults = Boolean(error || reply || pendingEvent);

  // Bring a new answer into view instead of leaving it below the fold.
  useEffect(() => {
    if (hasResults) {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [hasResults, reply, pendingEvent, error]);

  async function handleSend() {
    const trimmed = message.trim();
    if (!trimmed || loading) {
      return;
    }

    setLoading(true);
    setError("");
    setReply("");
    setPendingEvent(null);
    setConfirmError("");

    try {
      const data = await chatWithCalendar(trimmed);
      setReply(data.reply);
      setPendingEvent(data.pending_event);
      onMessageChange("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong while chatting");
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm() {
    if (!pendingEvent || confirming) {
      return;
    }

    setConfirming(true);
    setConfirmError("");

    try {
      const result = await confirmPendingEvent(pendingEvent.id);
      setPendingEvent({ ...pendingEvent, status: result.status });
    } catch (err) {
      setConfirmError(
        err instanceof Error ? err.message : "Could not add the event to Google Calendar"
      );
    } finally {
      setConfirming(false);
    }
  }

  return (
    <>
      {hasResults && (
        <div className="chat-results" ref={resultsRef} aria-live="polite">
          {error && (
            <div role="alert" className="chat-error">
              {error}
            </div>
          )}

          {reply && <div className="chat-reply">{reply}</div>}

          {pendingEvent && (
            <section aria-labelledby="pending-event-title" className="draft-card">
              <h2 id="pending-event-title">{pendingEvent.title}</h2>
              <p>
                Start:{" "}
                <time dateTime={pendingEvent.start_at}>{formatDraftDate(pendingEvent.start_at)}</time>
              </p>
              <p>
                End: <time dateTime={pendingEvent.end_at}>{formatDraftDate(pendingEvent.end_at)}</time>
              </p>

              {pendingEvent.status === "created" ? (
                <p className="draft-note draft-note-success">Added to Google Calendar.</p>
              ) : (
                <>
                  <p className="draft-note">
                    Draft only. This event has not been added to Google Calendar.
                  </p>
                  <button
                    type="button"
                    className="draft-confirm"
                    onClick={handleConfirm}
                    disabled={confirming}
                  >
                    {confirming ? "Adding..." : "Add to Google Calendar"}
                  </button>
                </>
              )}

              {confirmError && (
                <p role="alert" className="draft-note draft-note-error">
                  {confirmError}
                </p>
              )}
            </section>
          )}
        </div>
      )}

      <div className="composer-wrap">
        <div className="composer" aria-label="Assistant message composer">
          <textarea
            ref={inputRef}
            aria-label="Message your assistant"
            placeholder="Ask about your calendar..."
            rows={1}
            value={message}
            onChange={(event) => onMessageChange(event.target.value)}
            disabled={loading}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void handleSend();
              }
            }}
          />
          <button
            className="send-button"
            type="button"
            title="Send message"
            aria-label="Send message"
            onClick={handleSend}
            disabled={loading || !message.trim()}
          >
            <span className="send-icon" aria-hidden="true">
              {loading ? "…" : "↑"}
            </span>
          </button>
        </div>
        <div className="composer-meta">
          <span>GOOGLE CALENDAR</span>
          <span className="meta-divider" />
          <span>{loading ? "SENDING..." : "CONNECTION REQUIRED"}</span>
        </div>
      </div>
    </>
  );
}
