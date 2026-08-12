# Plenary AI — Phases Document

**Version:** 1.0  
**Date:** 2026-08-08  
**Branch:** `frontend-rebuild`

---

## Phase 5 — Frontend Application

Breakdown by two-developer split. **Shared work must complete first** since both developers depend on it.

Each sub-phase includes:
- Dependencies on earlier sub-phases
- Backend endpoints consumed (cross-reference `api.md`)
- Current status (not started / in progress / done)

---

### Phase 5.0 — Shared Foundation (MUST complete first)

**Purpose:** Design system, reusable components, API config, global state scaffolding

**Dependencies:** None

**Backend endpoints consumed:** None (setup only)

**Current status:** Not started

**Tasks:**
1. Design system/tokens (palette, type scale, spacing)
2. Reusable component library (buttons, cards, tables, modals, forms, toasts, loaders)
3. API configuration (axios instance, auth interceptor, token refresh, global error handling)
4. Global state management scaffolding (auth context, meeting context, AI context)

**Files to create:** `src/lib/api.ts`, `src/contexts/AuthContext.tsx`, `src/contexts/MeetingContext.tsx`, `src/contexts/AIContext.tsx`, `src/components/ui/*`

---

### Phase 5.1 — Dev 1: Authentication

**Purpose:** Login, register, JWT handling, protected routes, session management

**Dependencies:** Phase 5.0 (API config, global state)

**Backend endpoints consumed:**
- `POST /register` (no auth)
- `POST /login` (no auth)
- `GET /me` (requires JWT)

**Current status:** Not started

**Tasks:**
1. Login page (`/login`) with form, validation, error states
2. Register page (`/register`) with form, validation, error states
3. Auth context (JWT storage, login/logout, token refresh on 401)
4. Protected route wrapper (redirect to `/login` if not authenticated)
5. Session management (persist token, auto-refresh)

---

### Phase 5.2 — Dev 1: Dashboard

**Purpose:** Homepage, meeting stats, recent meetings, search, quick actions, nav sidebar/structure

**Dependencies:** Phase 5.0, 5.1 (auth flow), API config

**Backend endpoints consumed:**
- `GET /meetings` (list)
- `GET /search?q=...` (full-text search)
- `GET /meetings/filter?status=...` (filter by status)
- `GET /admin/processing` (admin-only: queued/failed/retry counts — needs is_admin)
- `GET /analytics/tokens` (admin-only: empty until AI-side integration)
- `GET /analytics/costs` (admin-only: empty until AI-side integration)

**Current status:** Not started

**Tasks:**
1. Dashboard layout (sidebar + main content)
2. Recent meetings list (sorted by created_at desc)
3. Meeting stats (total, processed, failed)
4. Search and filter inputs
5. Quick actions (upload, new meeting)

---

### Phase 5.3 — Dev 1: Meeting Management

**Purpose:** List, create, edit, delete, details, upload, download, reprocess

**Dependencies:** Phase 5.0, 5.1, 5.2

**Backend endpoints consumed:**
- `POST /meetings` (create)
- `GET /meetings` (list)
- `GET /meetings/{id}` (get)
- `PUT /meetings/{id}` (update)
- `DELETE /meetings/{id}` (delete)
- `POST /meetings/{id}/upload` (upload file)
- `GET /meetings/{id}/download` (signed URL)
- `POST /meetings/{id}/reprocess` (re-run pipeline)

**Current status:** Not started

**Tasks:**
1. Meeting list page
2. Meeting detail page (metadata, status, file info, AI outputs availability)
3. Upload modal with drag-and-drop, progress indicator
4. Download button (triggers signed URL download)
5. Reprocess button (triggers retry with status update)

---

### Phase 5.4 — Dev 1: Processing Monitor

**Purpose:** Upload progress, live WebSocket/SSE processing status, stages, retry, error notifications

**Dependencies:** Phase 5.0, 5.1, 5.3

**Backend endpoints consumed:**
- `GET /meetings/{id}/status` (poll)
- `GET /meetings/{id}/logs` (processing logs)
- `POST /meetings/{id}/retry` (retry failed)
- `GET /meetings/{id}/process/stream` (SSE)
- `WS /ws/meetings/{id}?token=<jwt>` (WebSocket)

**Current status:** Not started

**Tasks:**
1. Live progress bar (0-100 based on status)
2. Stage indicators (uploaded → queued → processing → transcribed → diarized → ocr_complete → completed → embedding_complete → summary_ready)
3. Retry button (only visible for FAILED meetings)
4. Error toast on failure (with error message)
5. Auto-reconnect on WebSocket disconnect

---

### Phase 5.5 — Dev 1: User Profile & Settings

**Purpose:** Profile view, password change, notification preferences

**Dependencies:** Phase 5.0, 5.1

**Backend endpoints consumed:**
- `GET /me` (current user profile)

**Current status:** Not started

**Tasks:**
1. Profile page (name, email, created_at)
2. Edit profile form
3. Change password form
4. Notification preferences (if backend supports it)

---

### Phase 5.6 — Dev 2: Transcript Viewer

**Purpose:** Speaker-attributed transcript, timestamp nav, search, speaker color coding

**Dependencies:** Phase 5.0, 5.1, Meeting context (current meeting)

**Backend endpoints consumed:**
- `GET /meetings/{id}` (get meeting to get transcript field)
- `GET /meetings/{id}/transcript` (segment list)

**Current status:** Not started

**Tasks:**
1. Transcript viewer page (`/transcript`)
2. Timestamp navigation (click to seek)
3. Speaker color coding
4. Search within transcript
5. Export transcript (button)

---

### Phase 5.7 — Dev 2: Meeting Intelligence Dashboard

**Purpose:** Executive brief, AI summary, action items, decisions, timeline

**Dependencies:** Phase 5.0, 5.1, Meeting context

**Backend endpoints consumed:**
- `POST /meetings/{id}/intelligence` (run agents, returns MeetingIntelligenceResult)
- `POST /meetings/{id}/qa` (question about meeting)

**Current status:** Not started

**Tasks:**
1. Intelligence page (`/intelligence`)
2. Executive brief section
3. AI summary section
4. Action items table
5. Decisions list
6. Timeline (timestamped events)
7. Suggested questions

---

### Phase 5.8 — Dev 2: Speaker Analytics

**Purpose:** Talk time, sentiment, word count, action ownership

**Dependencies:** Phase 5.0, 5.1, Meeting context

**Backend endpoints consumed:**
- `POST /meetings/{id}/intelligence` (speaker_insights returned)

**Current status:** Not started

**Tasks:**
1. Speaker analytics page (`/speaker-insights`)
2. Talk time chart (per speaker)
3. Word count breakdown
4. Sentiment per speaker
5. Action items owned per speaker

---

### Phase 5.9 — Dev 2: AI Chat

**Purpose:** Streaming responses, citation highlighting, suggested questions, conversation history

**Dependencies:** Phase 5.0, 5.1, Meeting context

**Backend endpoints consumed:**
- `POST /meetings/{id}/chat` (non-streaming QA)
- `POST /meetings/{id}/chat/stream` (SSE streaming QA)

**Current status:** Not started

**Tasks:**
1. Chat page (`/chat`)
2. Streaming response (token-by-token)
3. Citation highlighting (click to jump to transcript)
4. Suggested questions
5. Conversation history

---

### Phase 5.10 — Dev 2: Smart Recommendations & Analytics

**Purpose:** Smart recommendations, analytics (must distinguish backed vs. not-yet-implemented)

**Dependencies:** Phase 5.0, 5.1, Meeting context

**Backend endpoints consumed:**
- `POST /meetings/{id}/intelligence` (recommendations, insights returned)
- `GET /analytics/tokens` (empty until AI-side integration)
- `GET /analytics/costs` (empty until AI-side integration)
- `GET /analytics/cache` (empty until AI-side integration)
- `GET /analytics/models` (empty until AI-side integration)

**Current status:** Not started

**Tasks:**
1. Smart recommendations page (`/recommendations`)
2. Recommendations list (with sources)
3. Analytics page (`/analytics`)
4. Stub Phase 4 AI Optimization features as "Not yet available"

---

### Phase 5.11 — Integration Pass

**Purpose:** Both developers' modules wired together under shared nav/layout, cross-module state verified

**Dependencies:** All previous sub-phases

**Current status:** Not started

**Tasks:**
1. Global navigation with sidebar and top bar
2. Context switching (current meeting, current user)
3. Error handling consistency across modules
4. Loading states across all pages
5. Responsive design audit (mobile/tablet/desktop)

---

## Phase 6 — Deployment (Forward-looking)

**Status:** Not started

**Tasks:**
- Backend deployment (PostgreSQL, Redis, Supabase, Celery workers)
- Frontend deployment (static hosting, routing configuration)
- CI/CD pipeline setup
- Monitoring and alerting

---

## Phase 7 — Testing & QA (Forward-looking)

**Status:** Not started

**Tasks:**
- Component tests for shared UI library
- Page integration tests for critical user journeys
- E2E tests (playwright/cypress)
- Performance benchmarks

---

## Planned / Not Yet Implemented (Phase 4 AI Optimization)

These features appear in the roadmap but have **no backend endpoint** backing them yet. Stub them as "Not yet available" in the frontend:

| Feature | Endpoint/Status | Frontend Action |
|---------|-----------------|-----------------|
| Cost tracking UI | Tables exist but empty | Stub "Not yet available" |
| Token management UI | Tables exist but empty | Stub "Not yet available" |
| Dynamic model router | Tables exist but empty | Stub "Not yet available" |
| Prompt versioning | Not implemented | Stub "Not yet available" |
| Evaluation dashboards | Tables exist but empty | Stub "Not yet available" |

**Do not build against these endpoints.** They will be added in Phase 4 AI Optimization.
