# Plenary AI — Project Requirements Document

**Version:** 1.0  
**Date:** 2026-08-08  
**Branch:** `frontend-rebuild`  
**Project Root:** `/Users/purvamapari/Desktop/PLANERY/plenary-ai`

---

## 1. What This Product Is

Plenary AI is a meeting intelligence platform that transforms meeting recordings into actionable insights.

**Workflow:**
1. Users upload meeting recordings (audio/video/documents)
2. The system transcribes, diarizes, extracts OCR from video frames, and runs a multi-agent AI pipeline
3. Users view transcripts, summaries, action items, key decisions, and chat with meeting content via RAG

**Target Users:**
- **End Users:** Professionals who upload and review meeting recordings for action items, decisions, and key discussions.
- **Admins:** Platform operators who monitor processing health, user counts, and system-wide statistics.

---

## 2. Core Features

### Confirmed Working (Verified in Code)

**Backend (FastAPI)**
- Authentication: register, login, profile retrieval via JWT
- Meeting CRUD: create, list, get, update, delete, upload, download, reprocess
- Processing control: enqueue, status polling, retry failed meetings, processing logs
- AI output retrieval: transcript, OCR, summary, action items, decisions, questions, chunks
- Intelligence analysis: multi-agent LangGraph pipeline (summarizer, action_item, decision, risk, insights, recommendations, speaker_insights, timeline)
- Chat: RAG-based question answering with streaming and citations
- Admin dashboard: processing stats, cache stats, worker monitoring, platform aggregates
- Analytics: token usage, costs, cache analytics, model performance (tables present but data empty until AI-side integration)
- Config: read/write configuration keys (live-reload and restart-required)
- Search: full-text search and filtering across meetings
- Real-time: WebSocket and SSE streams for processing progress

**Frontend (Next.js 16 App Router)**
- Layout, routing, and providers scaffolded
- Pages scaffolded for: chat, intelligence, transcript, action-items, decisions, recommendations, search, speaker-insights, timeline, analytics, login

---

### Not Yet Implemented (Phase 4 & 5 Remaining)

**AI Optimization & LLMOps (Phase 4)**
- Cost/token tracking (tables exist but empty)
- Dynamic model routing (tables exist but empty)
- Prompt/model versioning
- Evaluation dashboards
- Parallel agent execution optimization

**Frontend (Phase 5)**
- Full dashboard with stats and quick actions
- Meeting upload UI with progress indicators
- Live processing monitor with WebSocket/SSE
- User profile and settings
- Speaker analytics page
- Smart recommendations and analytics page
- Global navigation and layout polish

---

## 3. Success Criteria

**Phase 5 — Frontend Application**
- All frontend pages rendered with working API integration
- Authentication flow functional end-to-end
- Meeting upload and processing monitoring working
- Intelligence dashboard rendering agent outputs
- AI chat working with citations
- Analytics and monitoring pages populated

**Phase 6 — Deployment**
- Backend deployed with PostgreSQL, Redis, and Supabase
- Frontend deployed with proper routing and static assets
- CI/CD pipeline operational

**Phase 7 — Testing & QA**
- Frontend component and integration tests written
- E2E test coverage for critical user journeys
- Performance benchmarks met

---

## 4. Explicitly Not Yet Available

The following items appear in the Phase 4 roadmap but are **not yet implemented** and should not be referenced as available features:

- Cost tracking and token management UI/backend
- Dynamic model router with latency/quality optimization
- Prompt versioning and experimentation dashboards
- Agent cache hit/miss analytics (tables exist, data empty)
- Model routing log analytics (tables exist, data empty)

---

## 5. Tech Stack Summary

**Backend:**
- FastAPI, SQLAlchemy (PostgreSQL/SQLite), Celery/Redis, pgvector
- Whisper (ASR), Pyannote (diarization), EasyOCR/PaddleOCR, Groq LLM
- LangGraph multi-agent pipeline

**Frontend:**
- Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, shadcn/ui
- Axios for API calls, TanStack Query for server state
- Radix UI primitives for accessible components

---

## 6. Known Gaps

- Frontend pages scaffolded but not wired to backend APIs
- Analytics tables exist but no data writing (AI-side integration pending)
- Cost tracking UI missing (tables exist but empty)
