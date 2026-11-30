"use client";

import { useRef, useState, type ReactNode } from "react";
import CalendarEvents from "./CalendarEvents";
import ChatComposer from "./ChatComposer";

type ChatWorkspaceProps = {
  suggestions: string[];
  children: ReactNode;
};

export default function ChatWorkspace({ suggestions, children }: ChatWorkspaceProps) {
  const [message, setMessage] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);

  function applySuggestion(suggestion: string) {
    setMessage(suggestion);
    // Put the cursor at the end so the suggestion can be edited before sending.
    requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(suggestion.length, suggestion.length);
    });
  }

  return (
    <>
      <div className="welcome-view">
        {children}
        <div className="suggestions" aria-label="Example questions">
          {suggestions.map((suggestion, index) => (
            <button
              type="button"
              className="suggestion"
              key={suggestion}
              onClick={() => applySuggestion(suggestion)}
            >
              <span className="suggestion-index">0{index + 1}</span>
              <span>{suggestion}</span>
              <span className="suggestion-arrow" aria-hidden="true">
                ↗
              </span>
            </button>
          ))}
        </div>
        <CalendarEvents />
      </div>
      <ChatComposer message={message} onMessageChange={setMessage} inputRef={inputRef} />
    </>
  );
}
