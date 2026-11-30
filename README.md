# Calendar Copilot

A chat assistant for Google Calendar that runs on a local LLM. Ask about your schedule in plain language ("What's on my calendar next week?", "Am I free on Friday after 5 PM?") or ask it to create an event. The assistant prepares a **draft**, and the event is written to Google Calendar only after you click **Add to Google Calendar**.

![Calendar Copilot: suggested questions, upcoming events, an assistant reply and an event draft waiting for confirmation](docs/screenshot.png)

## Features

- **Sign in with Google** (OAuth 2.0 with PKCE). Your Google tokens stay on the backend, and the browser only gets an `HttpOnly` session cookie.
- **Upcoming events** for the next 7 days, listed on the home page.
- **Chat about your calendar.** The model calls a `get_calendar_events` tool, and the backend fetches the events and returns them to the model.
- **Create events in two steps.** The model calls `propose_calendar_event`, the backend validates the arguments and stores a draft, and the UI shows the draft with a confirm button. The event reaches Google Calendar only after that click.
- **Suggested questions.** Clicking one fills in the chat input.
- **Runs locally.** The LLM runs in [Ollama](https://ollama.com) (`qwen3` by default), so there are no paid API calls.

## Tech stack

| Part     | Technology                                                                           |
| -------- | ------------------------------------------------------------------------------------ |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4                        |
| Backend  | Python 3.12, FastAPI, SQLAlchemy 2, SQLite                                           |
| LLM      | Ollama, called through its OpenAI-compatible endpoint with the `openai` Python SDK   |
| Google   | Google OAuth 2.0 and the Google Calendar API v3                                      |

## How it works

```
┌──────────────┐   cookie session   ┌──────────────────┐   tool calls   ┌──────────────┐
│  Next.js UI  │ ─────────────────▶ │     FastAPI      │ ◀────────────▶ │ Ollama (LLM) │
│  apps/web    │ ◀───────────────── │     apps/api     │                └──────────────┘
└──────────────┘                    │                  │   OAuth + API  ┌──────────────┐
                                    │  SQLite: accounts│ ◀────────────▶ │ Google       │
                                    │  sessions, drafts│                │ Calendar     │
                                    └──────────────────┘                └──────────────┘
```

**Who is responsible for what**

- **Next.js** handles views, UI state, the chat input and the explicit confirmation of drafts. It never sees Google tokens.
- **FastAPI** handles sessions, validation, token storage, drafts, and all communication with Google and the LLM.
- **The LLM** only interprets messages and returns text or a structured tool call. It never gets tokens and never calls Google itself.

**Signing in**

1. The frontend sends the browser to `GET /auth/google`. The backend redirects to Google with `state` and a PKCE code verifier, both kept in short-lived cookies.
2. Google redirects back to `GET /auth/callback`. The backend checks `state`, exchanges the code for tokens, and requires the `calendar.events.owned` scope to have been granted.
3. The refresh token is encrypted with Fernet (`TOKEN_ENCRYPTION_KEY`) and stored in SQLite. The browser gets a random session token in an `HttpOnly` cookie, and the database stores only its SHA-256 hash. Sessions expire after 7 days.

**Chat** (`POST /api/chat`)

1. The backend sends the model a system prompt (with the current date and time in Europe/Warsaw), the user's message, and two tools: `get_calendar_events` and `propose_calendar_event`.
2. When the model calls `get_calendar_events`, the backend fetches the events from Google and makes a second model call so the model can write the answer from real calendar data.
3. When the model calls `propose_calendar_event`, the backend validates the arguments with Pydantic (timezone required, end after start), saves a `pending_event` row, and returns it to the UI as `pending_event`.

**Creating an event** (`POST /api/pending_events/{id}/confirm`)

The backend checks that the draft belongs to the signed-in user and still has the status `pending`. It then calls `events.insert` on the user's primary calendar and marks the draft as `created`. A draft cannot be confirmed twice: a second request gets `409`.

## Running locally

### Prerequisites

- **Node.js** 20.9 or newer, with npm
- **Python** 3.12
- **Ollama**, with a model that supports tool calling:
  ```bash
  ollama pull qwen3
  ```
- A **Google Cloud project** with an OAuth client (see the next section)

### 1. Set up Google OAuth

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Google Calendar API**.
2. Configure the **OAuth consent screen**:
   - Add the scopes `openid`, `.../auth/userinfo.email` and `.../auth/calendar.events.owned`.
   - While the app is in *Testing*, add your Google account under **Test users**.
3. Create an **OAuth client ID** of type *Web application* with this authorized redirect URI:
   ```
   http://localhost:8000/auth/callback
   ```
4. Copy the client ID and the client secret.

### 2. Backend (`apps/api`)

```bash
cd apps/api
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Generate an encryption key for refresh tokens:

```bash
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Create `apps/api/.env`:

```env
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
GOOGLE_REDIRECT_URI=http://localhost:8000/auth/callback
TOKEN_ENCRYPTION_KEY=the-key-generated-above

# Optional (defaults shown)
FRONTEND_ORIGIN=http://localhost:3000
OLLAMA_BASE_URL=http://localhost:11434/v1
OLLAMA_MODEL=qwen3:latest
# DATABASE_URL=sqlite:///./calendar_assistant.db
```

Start the API. Run it from inside `apps/api`, because the modules are imported by name:

```bash
uvicorn main:app --reload --port 8000
```

The SQLite database and its tables are created on first start. Interactive API docs are at <http://localhost:8000/docs>.

> When `GOOGLE_REDIRECT_URI` points to `http://localhost`, `main.py` sets `OAUTHLIB_INSECURE_TRANSPORT=1` so OAuth works over plain HTTP. This is for local development only. Use HTTPS in any other environment.

### 3. Frontend (`apps/web`)

```bash
cd apps/web
npm install
```

Create `apps/web/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Start the dev server:

```bash
npm run dev
```

### 4. Use the app

1. Make sure Ollama is running (`ollama serve` or the Ollama desktop app).
2. Open <http://localhost:3000> and sign in with Google. On the consent screen, allow access to your calendar events.
3. Ask a question or click a suggestion. To create an event, try *"Add a one-hour workout for Tuesday at 6 PM."*, check the draft card, and click **Add to Google Calendar**.

## API endpoints

| Method | Path                                  | Description                                              |
| ------ | ------------------------------------- | -------------------------------------------------------- |
| GET    | `/health`                             | Health check                                             |
| GET    | `/auth/google`                        | Start Google sign-in                                     |
| GET    | `/auth/callback`                      | OAuth callback; creates the session                      |
| GET    | `/auth/session`                       | Current session status                                   |
| POST   | `/auth/logout`                        | Delete the session                                       |
| GET    | `/calendar/events?time_min&time_max`  | Events from the primary calendar                         |
| POST   | `/api/chat`                           | Send a message; returns `reply` and an optional `pending_event` |
| POST   | `/api/pending_events/{id}/confirm`    | Create the drafted event in Google Calendar              |

## Project structure

```
calendar-assistant/
├── apps/
│   ├── api/                    # FastAPI backend
│   │   ├── main.py             # App, CORS, routers, table creation
│   │   ├── config/settings.py  # Settings loaded from .env
│   │   ├── database.py         # SQLAlchemy engine and session
│   │   ├── models/             # GoogleAccount, GoogleSession, PendingEvent
│   │   ├── routers/            # auth, calendar, chat, pending_events, health
│   │   └── services/           # Google Calendar client, sessions, token encryption
│   └── web/                    # Next.js frontend
│       ├── app/page.tsx        # Home page
│       ├── app/components/     # ChatWorkspace, ChatComposer, CalendarEvents, ...
│       └── lib/api.ts          # Typed API client
└── docs/                       # Project plan, technical decisions, screenshot
```

## Limitations

- **The chat has no memory.** Each message is sent without the earlier conversation, so a reply like "yes" or "make it 30 minutes" has no context.
- **Results depend on the local model.** A small local model can skip a tool call or misread a date, so always check the draft before confirming. Each model call is limited to 2048 tokens and the client times out after 120 seconds.
- **There are no database migrations.** Tables are created with `create_all`, which does not change tables that already exist. After changing a model, update or recreate its table.
- **Times are interpreted in Europe/Warsaw**, and events are always created in the primary calendar.
- **This is development-only setup.** Secure cookies, CSRF protection and key management for production are not configured yet.

## Further reading

- [`docs/PROJECT_PLAN.md`](docs/PROJECT_PLAN.md): MVP scope and plan (in Polish)
- [`docs/TECHNICAL_DECISIONS.md`](docs/TECHNICAL_DECISIONS.md): architecture and technical decisions (in Polish)
