# Plenary AI — Run & Verify Instructions

**Branch:** `frontend-rebuild`  
**Last updated:** 2026-08-09  
**Covers:** Full stack — backend (FastAPI + Celery + Redis) and frontend (Next.js)

---

## Quick reference — what runs where

| Service | URL | Start command |
|---------|-----|---------------|
| FastAPI backend | `http://localhost:8000` | `uvicorn backend.main:app --reload` |
| Swagger / API docs | `http://localhost:8000/docs` | *(backend running)* |
| Next.js frontend | `http://localhost:3000` | `npm run dev` |
| Redis broker | `localhost:6379` | `docker compose up redis` |
| Celery worker | *(background)* | `celery -A backend.celery_app worker ...` |

You need **four terminal tabs** running simultaneously for full functionality.

---

## Part 1 — Prerequisites

Before starting anything, confirm these are installed on your machine:

```bash
# Node.js (must be v18+)
node --version       # expect v22.x or v18+

# npm
npm --version        # expect 9+

# Python in venv
source venv/bin/activate
python --version     # expect Python 3.11.x

# Docker (for Redis)
docker --version     # expect Docker 29.x or higher

# ffmpeg (needed by the audio pipeline)
ffmpeg -version      # if missing: brew install ffmpeg
```

If any of these are missing, install them before proceeding.

---

## Part 2 — Environment setup

### 2.1 Backend `.env`

The `.env` file lives at the repo root (`plenary-ai/.env`). It is already present. Key values to confirm are set:

```
SECRET_KEY=<at least 32 random characters>
DATABASE_URL=sqlite:///./plenary_ai.db        # local dev (SQLite)
REDIS_URL=redis://localhost:6379/0
GROQ_API_KEY=<your Groq API key>              # required for real AI processing
HF_TOKEN=<your Hugging Face token>            # required for speaker diarization
AI_PROVIDER=real                              # set to "mock" to skip real models
```

To skip real AI model calls during frontend development, set:

```
AI_PROVIDER=mock
```

### 2.2 Frontend `.env.local`

The frontend has no `.env.local` yet. Create one at `frontend_backup/.env.local`:

```bash
# From the repo root:
echo "NEXT_PUBLIC_API_URL=http://localhost:8000" > frontend_backup/.env.local
```

This tells the Next.js API client (`lib/api/client.ts`) where the backend is. Without it the client falls back to `http://localhost:8000` anyway, but having the file makes it explicit and overridable.

### 2.3 Python dependencies

```bash
# From the repo root, with venv active:
source venv/bin/activate
pip install -r requirements.txt
```

If this fails or packages conflict, do a clean reinstall:

```bash
rm -rf venv
python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
```

### 2.4 Database migrations

SQLite (local dev) tables are created automatically on server start. For PostgreSQL (production), run:

```bash
source venv/bin/activate
python -m alembic upgrade head
# Expected last line: Running upgrade ... -> e5f6a7b8c9d0
```

You can verify the current migration head:

```bash
python -m alembic current
# Expected: e5f6a7b8c9d0 (head)
```

### 2.5 Frontend dependencies

```bash
cd frontend_backup
npm install
```

---

## Part 3 — Starting the full stack

Open four terminal tabs. Run each command in its own tab from the repo root (`plenary-ai/`).

### Tab 1 — Redis (Docker)

```bash
docker compose up redis
```

Wait for:
```
Ready to accept connections tcp
```

Redis runs on port `6379`. The Celery worker and FastAPI both connect to it.

### Tab 2 — FastAPI backend

```bash
source venv/bin/activate
uvicorn backend.main:app --reload
```

Wait for:
```
Application startup complete.
INFO:     Uvicorn running on http://127.0.0.1:8000 (Press CTRL+C to quit)
```

### Tab 3 — Celery worker

**macOS / Linux:**
```bash
source venv/bin/activate
celery -A backend.celery_app worker --loglevel=info
```

**Windows only** (must use `--pool=solo`):
```powershell
.\venv\Scripts\Activate.ps1
celery -A backend.celery_app worker --loglevel=info --pool=solo
```

Wait for:
```
celery@<hostname> ready.
```

Celery processes meeting uploads in the background. The FastAPI server stays responsive while Celery handles long-running transcription/AI jobs.

### Tab 4 — Next.js frontend

```bash
cd frontend_backup
npm run dev
```

Wait for:
```
▲ Next.js 16.3.0
- Local:   http://localhost:3000
- Ready in Xs
```

---

## Part 4 — Verifying the backend

With the backend running, confirm each layer works before touching the frontend.

### 4.1 Root health check

```bash
curl http://localhost:8000/
# Expected: {"message":"Plenary AI backend is running"}
```

### 4.2 Swagger UI

Open in browser: `http://localhost:8000/docs`

Expected groups: **Authentication**, **Meetings**, **Processing**, **Chat**, **Search**, **Analytics**, **Config**, **Admin**, **SSE**

All routes appear under both `/` and `/api/v1/` prefixes.

### 4.3 Register and login

```bash
# Register
curl -s -X POST http://localhost:8000/register \
  -H "Content-Type: application/json" \
  -d '{"full_name":"Test User","email":"test@example.com","password":"password123"}' \
  | python3 -m json.tool
# Expected: 201 {"id":1,"email":"test@example.com","full_name":"Test User",...}

# Login — returns JWT
curl -s -X POST http://localhost:8000/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}' \
  | python3 -m json.tool
# Expected: {"access_token":"eyJ...","token_type":"bearer"}

# Save the token for subsequent calls
TOKEN=$(curl -s -X POST http://localhost:8000/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

echo $TOKEN   # should be a long JWT string
```

### 4.4 Authenticated endpoint

```bash
curl -s http://localhost:8000/me \
  -H "Authorization: Bearer $TOKEN" \
  | python3 -m json.tool
# Expected: {"id":1,"email":"test@example.com","full_name":"Test User",...}
```

### 4.5 Meeting CRUD

```bash
# Create a meeting record
curl -s -X POST http://localhost:8000/meetings \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Q3 Planning","description":"Quarterly sync"}' \
  | python3 -m json.tool
# Expected: 201 {"id":1,"title":"Q3 Planning","status":"uploaded",...}

# List meetings
curl -s http://localhost:8000/meetings \
  -H "Authorization: Bearer $TOKEN" \
  | python3 -m json.tool
# Expected: 200 [{"id":1,...}]
```

### 4.6 Celery / Redis connectivity

```bash
# Check Redis is reachable
docker exec plenary_ai_redis redis-cli PING
# Expected: PONG

# Check Celery can connect to the broker
source venv/bin/activate
python3 -c "
from backend.celery_app import celery_app
from kombu import Connection
c = Connection(celery_app.conf.broker_url)
c.connect()
print('Celery broker connection: OK')
c.close()
"
```

### 4.7 Run the backend test suite

```bash
source venv/bin/activate

# Full suite
python -m pytest backend/tests/ -q
# Expected: 270 passed, 14 skipped, 0 failed

# With coverage
python -m pytest backend/tests/ --cov=backend --cov-report=term-missing -q
# Expected: ~68% coverage

# Phase 5 only
python -m pytest backend/tests/test_phase5_platform.py -v
# Expected: 57 tests all PASSED

# Agents only
python -m pytest backend/tests/agents/ -q
# Expected: 183 tests all PASSED
```

---

## Part 5 — Verifying the frontend

With both backend and frontend running (`http://localhost:3000`), walk through each page.

### 5.1 Root redirect

Open `http://localhost:3000`

Expected: the app detects no auth token and redirects to `/login`.

### 5.2 Auth layout (split panel)

Open `http://localhost:3000/login`

Expected:
- Left panel: dark background, Plenary AI logo, product feature bullets
- Right panel: login form card
- On mobile (resize browser to < 1024px): left panel hidden, logo centered above form

### 5.3 Login

Fill in the credentials you created via curl above and submit.

Expected: redirect to `/dashboard` with sidebar + header visible.

> **Important note — auth endpoint mismatch:**  
> The backend's `/login` route expects JSON: `{"email":"...","password":"..."}`.  
> The `AuthContext.tsx` currently posts as OAuth2 form-encoded (`username` + `password`).  
> To fix this, update `AuthContext.tsx` — change the login call from `x-www-form-urlencoded` with `username` to JSON with `email`. See the known issues section below (Section 7) for the exact fix.

### 5.4 Register

Open `http://localhost:3000/register`

Expected:
- Split-panel layout identical to login
- Name (optional), email, password, confirm fields
- Validation fires on blur; submit disabled until all fields pass

### 5.5 Dashboard

URL: `/dashboard`

Expected:
- 4 stat cards: Total meetings, Analyzed, Processing, Total recorded
- Quick-action banner (dark bg) with Upload button
- Recent meetings list (empty on first run — shows the empty state with upload CTA)

### 5.6 Meetings list

URL: `/meetings`

Expected:
- Search bar + Upload button in toolbar
- Card grid (empty state on first run)
- Upload a file at `/meetings/upload` — see progress bar

### 5.7 Meeting detail with tab nav

After uploading and processing a meeting, open:
`/meetings/1/intelligence`

Expected:
- Breadcrumb: `Meetings > <meeting title>`
- 9-tab bar: Intelligence / Transcript / Chat / Analytics / Action Items / Decisions / Recommendations / Speakers / Timeline
- Each tab navigates to the correct view and inherits the sidebar/header shell

### 5.8 Global search

URL: `/search`

Expected: Search dashboard loads, search bar is focused, results appear on submit.

### 5.9 Settings

URL: `/settings`

Expected: Profile, Password, and API sections. Profile update uses the backend `/me` PATCH endpoint.

### 5.10 Auth guard

Open `/dashboard` in an incognito window (no token).

Expected: redirect to `/login?next=%2Fdashboard`.

### 5.11 Marketing landing page

URL: `http://localhost:3000` while logged out — or visit directly after logging out.

The root page redirects to `/login` when no auth token exists. To view the marketing page directly, the marketing route group currently serves at `/` only when accessed without an active session. Alternatively open it by temporarily setting `router.replace("/")` in the root page to test the marketing layout.

> **Note:** The landing page at `(marketing)/page.tsx` is on the same route `/` as the root page. Next.js will serve the `(marketing)` layout only when no other route group matches. At present, `app/page.tsx` (the root redirect) takes precedence. To preview the landing page, temporarily rename `app/page.tsx` to `app/page.tsx.bak`, visit `http://localhost:3000`, then restore it.

### 5.12 Design system showcase (dev only)

URL: `http://localhost:3000/design-system`

Expected: Full token/component reference page — colour swatches, typography scale, button variants, card elevation, pipeline status badges, input states, motion tokens. Not linked from any production nav.

---

## Part 6 — Running backend and frontend together

Here is the canonical command set for a single session. Open 4 terminal tabs:

**Tab 1 — Redis**
```bash
cd /Users/purvamapari/Desktop/PLANERY/plenary-ai
docker compose up redis
```

**Tab 2 — FastAPI**
```bash
cd /Users/purvamapari/Desktop/PLANERY/plenary-ai
source venv/bin/activate
uvicorn backend.main:app --reload
```

**Tab 3 — Celery**
```bash
cd /Users/purvamapari/Desktop/PLANERY/plenary-ai
source venv/bin/activate
celery -A backend.celery_app worker --loglevel=info
# Windows: add --pool=solo
```

**Tab 4 — Next.js**
```bash
cd /Users/purvamapari/Desktop/PLANERY/plenary-ai/frontend_backup
npm run dev
```

Then open `http://localhost:3000`.

### Startup order matters

```
Redis  →  FastAPI  →  Celery  →  Next.js
```

Redis must be ready before FastAPI or Celery try to connect. If you start FastAPI before Redis you'll see a connection error on startup — just restart FastAPI after Redis is up.

---

## Part 7 — Known issues and fixes needed

These are issues discovered during the frontend rebuild that require a small fix before the auth flow works end-to-end.

### Issue 1 — Login endpoint contract mismatch

**Problem:** The backend's `POST /login` expects JSON `{"email":..., "password":...}`. The `AuthContext.tsx` currently posts `application/x-www-form-urlencoded` with field name `username` (OAuth2 password flow convention).

**Fix** — update the `login` function in `contexts/AuthContext.tsx`:

```typescript
// Replace this block:
const formData = new URLSearchParams();
formData.append("username", credentials.email);
formData.append("password", credentials.password);

const res = await apiClient.post<{ access_token: string; token_type: string }>(
  "/auth/token",
  formData.toString(),
  { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
);

// With this:
const res = await apiClient.post<{ access_token: string; token_type: string }>(
  "/login",
  { email: credentials.email, password: credentials.password }
);
```

> **Note:** The backend currently exposes `/login` and `/register` without an `/auth/` prefix. Check `backend/routes/auth.py` for exact paths, or verify at `http://localhost:8000/docs` before changing.

### Issue 2 — `/auth/me` vs `/me`

The `AuthContext.tsx` calls `GET /auth/me`. The actual backend route (from `auth.py`) is `GET /me`. Fix:

```typescript
// Change:
apiClient.get<User>("/auth/me")
// To:
apiClient.get<User>("/me")
```

### Issue 3 — `AI_PROVIDER=real` requires models on first run

When `AI_PROVIDER=real`, the Whisper model and sentence-transformers model download on first use (~1–4 GB). This happens silently in the Celery worker the first time you trigger processing. If processing appears stuck, check the Celery tab — it will show download progress.

To skip this during frontend development:

```
# In .env:
AI_PROVIDER=mock
```

### Issue 4 — Supabase not required for local SQLite dev

The `backend/config.py` `Settings.__init__` raises `ValueError` if `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` are missing. The `.env` already has placeholder credentials. Do not remove them even if you're using SQLite locally — they satisfy the validation check.

---

## Part 8 — Environment variables reference

| Variable | Required | Default | Purpose |
|----------|----------|---------|---------|
| `SECRET_KEY` | Yes | — | JWT signing key |
| `DATABASE_URL` | Yes | — | SQLite or PostgreSQL URL |
| `REDIS_URL` | Yes | `redis://localhost:6379/0` | Celery broker |
| `GROQ_API_KEY` | For real AI | — | LLM calls (Llama 3) |
| `HF_TOKEN` | For diarization | — | Hugging Face pyannote |
| `AI_PROVIDER` | No | `real` | `real` or `mock` |
| `SUPABASE_URL` | Yes (config check) | — | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (config check) | — | Supabase service key |
| `NEXT_PUBLIC_API_URL` | No | `http://localhost:8000` | Frontend API base URL |

---

## Part 9 — What has been built (status summary)

### Backend (complete)

| Phase | Status | Notes |
|-------|--------|-------|
| Phase 1 — Auth + CRUD | ✅ Complete | `/register`, `/login`, `/me`, meetings CRUD |
| Phase 2 — Upload + processing | ✅ Complete | Celery pipeline, Whisper, diarization, OCR |
| Phase 3 — RAG + embeddings | ✅ Complete | pgvector, chunking, semantic search |
| Phase 4 — Multi-agent pipeline | ✅ Complete | 6 independent agents via LangGraph |
| Phase 5 — Platform services | ✅ Complete | SSE, admin, analytics, config endpoints |
| Phase 6 — AI optimization | ✅ Complete | Caching, guardrails, model routing stubs |
| Test suite | ✅ 270 passed | `python -m pytest backend/tests/ -q` |

### Frontend (frontend-rebuild branch)

| Area | Status | Route |
|------|--------|-------|
| Design tokens (D0) | ✅ Complete | `globals.css`, `src/lib/styles.ts` |
| Typography (D0) | ✅ Complete | Plus Jakarta Sans + Inter + JetBrains Mono |
| Design system showcase | ✅ Complete | `/design-system` |
| Token audit | ✅ Complete | 0 raw `slate-*`/`indigo-*`/`blue-*` in components |
| Auth context + API client | ✅ Complete | `contexts/AuthContext.tsx`, `lib/api/client.ts` |
| App shell layout | ✅ Complete | `app/(app)/layout.tsx`, Sidebar, Header |
| Dashboard | ✅ Complete | `/dashboard` |
| Meetings list | ✅ Complete | `/meetings` |
| Meeting upload | ✅ Complete | `/meetings/upload` |
| Settings | ✅ Complete | `/settings` |
| Meeting detail shell | ✅ Complete | `/meetings/[id]/layout.tsx` — 9-tab nav |
| All AI feature pages | ✅ Wired | `/meetings/[id]/{intelligence,transcript,chat,...}` |
| Global search | ✅ Wired | `/search` |
| Auth layout | ✅ Complete | `/login`, `/register` — split panel |
| Marketing landing | ✅ Complete | `(marketing)/page.tsx` |
| Logo | ✅ Complete | Sidebar, auth layout, marketing nav, favicon |
| Login/register auth fix | ⚠ Needed | See Issue 1 and Issue 2 in Section 7 |

### Docs

| File | Purpose |
|------|---------|
| `docs/design.md` | Design system reference, gap analysis, decisions, build sequence |
| `docs/instructions.md` | This file — run, verify, known issues |
| `docs/Rules.md` | Stack constraints, coding rules |
| `docs/Phases.md` | Phase-by-phase feature plan |
| `docs/api.md` | Full API contract reference |
| `integration.md` | Backend phase 3–5 integration verification guide |
