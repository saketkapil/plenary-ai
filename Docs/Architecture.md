# Plenary AI — Architecture Document

**Version:** 1.0  
**Date:** 2026-08-08  
**Branch:** `frontend-rebuild`

---

## 1. System Overview

Plenary AI is a meeting intelligence platform that transforms meeting recordings into actionable insights.

**High-level flow:**
```
Upload → Processing Queue → AI Pipeline (transcribe, diarize, OCR, chunk, embed) → Storage → API → Frontend
                                        ↓
                              WebSocket/SSE Streaming (progress updates)
                                        ↓
                              Chat (RAG + streaming LLM response)
```

---

## 2. Tech Stack

### Backend (`/backend`)
- **Framework:** FastAPI (async, typed, Swagger `/docs`)
- **Database:** PostgreSQL (via Supabase) with SQLite fallback for local dev
- **Migrations:** Alembic
- **Async Tasks:** Celery + Redis (task queue, pub/sub for WebSocket events)
- **Vector Search:** pgvector (PostgreSQL extension)
- **AI Services:**
  - Whisper (ASR)
  - Pyannote (speaker diarization)
  - EasyOCR/PaddleOCR (video OCR)
  - Groq LLM (summary, insights, QA)
  - Sentence-transformers (embeddings)
- **Storage:** Supabase Storage (signed URLs, file upload)
- **Authentication:** JWT (HS256, 60-minute expiry)
- **Caching:** Agent output cache (optional Redis caching layer)

### Frontend (`/frontend_backup`)
- **Framework:** Next.js 16 App Router (React 19, TypeScript, Tailwind CSS 4)
- **UI:** shadcn/ui (Radix primitives, Lucide icons)
- **State Management:** TanStack Query (server state), local React state
- **API Client:** Axios with auth interceptor and token refresh
- **Styling:** Tailwind CSS 4 (arbitrary values, postcss config in place)

---

## 3. Folder Structure

### Backend (`/Users/purvamapari/Desktop/PLANERY/plenary-ai/backend`)

```
backend/
├── api/               # API utilities
├── auth/              # JWT handler, dependencies
├── core/              # Exception hierarchy, logger
├── crud/              # Database CRUD helpers (meeting_chunk)
├── database/          # Session factory, engine, SQLite/Postgres switch
├── middleware/        # Rate limiting, CORS
├── models/            # SQLAlchemy ORM models (11 tables)
├── repositories/      # Repository layer (if any)
├── routes/            # FastAPI routers (12 modules)
├── schemas/           # Pydantic request/response schemas
├── services/          # Business logic (meeting, upload, storage, AI pipeline, agents, chat, rag, evaluation)
├── tasks.py           # Celery task entrypoint (process_meeting)
├── main.py            # App factory, router registration
└── celery_app.py      # Celery app configuration
```

**Routes (12 modules):**
- `auth.py` — register, login, me
- `meeting.py` — CRUD, upload, download, reprocess, chunks, intelligence, qa
- `processing.py` — enqueue, status, retry, logs, all AI result reads
- `intelligence.py` — duplicate (not registered)
- `chat.py` — RAG chat with streaming
- `websocket.py` — real-time progress via WS
- `sse.py` — real-time progress via SSE
- `admin.py` — admin dashboard stats (requires is_admin)
- `analytics.py` — token, cost, cache, model analytics
- `config.py` — read/write config keys
- `search.py` — full-text search, filter
- `monitoring.py` — latency, resources, cache, model usage, agent timings

### Frontend (`/Users/purvamapari/Desktop/PLANERY/plenary-ai/frontend_backup`)

```
frontend_backup/
├── app/                     # Next.js 16 App Router
│   ├── layout.tsx
│   ├── page.tsx
│   ├── providers.tsx
│   ├── login/page.tsx       # Login page
│   ├── chat/page.tsx        # Chat page
│   ├── intelligence/page.tsx
│   ├── transcript/page.tsx
│   ├── action-items/page.tsx
│   ├── decisions/page.tsx
│   ├── recommendations/page.tsx
│   ├── search/page.tsx
│   ├── speaker-insights/page.tsx
│   ├── timeline/page.tsx
│   └── analytics/page.tsx
├── components/              # UI components
│   └── ui/                  # shadcn/ui primitives
├── src/
│   ├── services/            # API clients (10 services)
│   ├── hooks/               # React hooks (11 hooks)
│   ├── types/               # TypeScript types
│   └── components/          # Additional components
└── lib/                     # Utilities
```

---

## 4. Data Flow Diagram (ASCII)

```
+----------+     +------------+     +------------------+     +-------------+
|  Frontend|---->|  FastAPI   |---->|  Celery / Redis  |---->|  PostgreSQL |
| (Next.js)|<----|  (Routes)  |<----|  (Async Tasks)   |<----|  + pgvector |
+----------+     +------------+     +------------------+     +-------------+
     |                |                  |                         |
     |                |                  |                         |
     |                v                  v                         |
     |         +---------------+   +--------------------+          |
     |         | WebSocket/SSE |   | Agent Output Cache |          |
     |         |  (progress)   |   |  (agent outputs)   |          |
     |         +---------------+   +--------------------+          |
     |                                                             |
     |         +----------------+                                  |
     +-------->|  Supabase      |                                  |
               |  Storage       |                                  |
               +----------------+                                  |
                                                                   |
        +----------------+    +----------------+                  |
        |  Groq LLM      |    |  Embeddings    |                  |
        |  (summary/QA)  |    |  (pgvector)    |                  |
        +----------------+    +----------------+                  |
```

---

## 5. Frontend Architecture

**Framework:** Next.js 16 App Router  
**State Strategy:**
- Server state: TanStack Query (react-query) — caching, refetch, pagination
- Client state: React useState/useReducer + Context for auth/meeting/AI/loading state

**API Pattern:**
- Shared axios instance with auth interceptor
- Token refresh logic in interceptor
- Global error handling for 401/403/422/5xx

**Routing:**
- Protected routes via Layout wrapper with auth check
- Public routes: login, register

**WebSocket/SSE Integration:**
- WebSocket: `/ws/meetings/{id}?token=<jwt>`
- SSE: `/meetings/{id}/process/stream`
- Both provide `event`, `progress`, `meeting_id`, `error`, `timestamp`

---

## 6. Two-Developer Split

### Frontend Developer 1 — Core Application
- Authentication (login, register, JWT handling, protected routes, session management)
- Dashboard (homepage, meeting stats, recent meetings, search, quick actions)
- Meeting Management (list, create, edit, delete, details, upload, download, reprocess)
- Processing Monitor (upload progress, live WebSocket/SSE processing status, stages, retry, error notifications)
- User Profile & Settings

### Frontend Developer 2 — AI Experience
- Transcript Viewer (speaker-attributed transcript, timestamp nav, search, speaker color coding)
- Meeting Intelligence Dashboard (executive brief, AI summary, action items, decisions, timeline)
- Speaker Analytics (talk time, sentiment, word count, action ownership)
- AI Chat (streaming responses, citation highlighting, suggested questions, conversation history)
- Smart Recommendations & Analytics (stubbed "not yet available" for Phase 4 items)

---

## 7. Shared Components & Configuration

### Shared UI Library
- Buttons, cards, tables, modals, forms, toasts, loaders
- Theme tokens (palette, type scale, spacing)
- Responsive design (mobile-first)

### Shared API Configuration
- Axios instance with base URL, auth header, refresh token on 401
- Global error toast handling (real copy, not stack traces)

### Shared State Management
- Auth context (current user, login/logout, token refresh)
- Meeting context (current meeting, loading state, error state)
- AI context (current query, streaming state, citation state)

---

## 8. Not Yet Backed by Working Endpoints

**AI Optimization & LLMOps (Phase 4) — marked as "not available":**
- Cost tracking UI/backend (tables exist but no data)
- Token management UI/backend (tables exist but no data)
- Dynamic model routing (tables exist but no data)
- Prompt versioning and experimentation dashboards
- Evaluation metrics and dashboard

These features should be stubbed with "Coming Soon" or "Not yet available" in the frontend rather than attempting to integrate with non-existent backend data.
