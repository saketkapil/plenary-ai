# Plenary AI

**Plenary AI** is an intelligent meeting intelligence platform that transcribes, analyzes, and extracts actionable insights from audio and video meeting recordings. Powered by state-of-the-art speech-to-text, speaker diarization, multimodal OCR, and multi-agent LLM reasoning workflows.

---

## Key Capabilities

- **Audio & Video Processing:** Whisper-based transcription, PyAnnote speaker diarization, and video frame OCR.
- **Multi-Agent Intelligence:** Specialized AI agents extract:
  - Executive Summaries & Key Topics
  - Action Items with assignees and due dates
  - Key Decisions & Reasoning
  - Risks, Blockers & Open Questions
  - Speaker Talk-Time & Participation Insights
- **RAG & Hybrid Search:** Vector search (pgvector / embeddings) combined with metadata filtering for fast semantic search across past meetings.
- **Real-Time Interactive UI:** Modern Next.js 16 App Router dashboard with dark mode, live meeting processing status (SSE/WebSockets), audio waveform navigation, and interactive meeting intelligence inspection.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Motion, shadcn/ui, TanStack Query |
| **Backend** | Python 3.11+, FastAPI, Celery, Redis, SQLAlchemy 2.0, PostgreSQL (Supabase with pgvector) |
| **AI / ML** | Faster-Whisper, PyAnnote Audio, HuggingFace Sentence Transformers, Tesseract / EasyOCR, LangChain / LangGraph, Groq / OpenAI |

---

## Directory Structure

```plaintext
plenary-ai/
├── backend/                  # FastAPI Application & AI Pipeline
│   ├── api/                  # API dependency injection & utilities
│   ├── auth/                 # JWT authentication & session dependencies
│   ├── core/                 # Global configuration, exceptions & logging
│   ├── crud/                 # Low-level SQLAlchemy CRUD operations
│   ├── database/             # DB connection engines & session factories
│   ├── middleware/           # Rate limiting and security middleware
│   ├── models/               # SQLAlchemy ORM database models
│   ├── repositories/         # Domain repositories with session management
│   ├── routes/               # FastAPI route controllers
│   ├── schemas/              # Pydantic request/response schemas
│   ├── services/             # Core business logic
│   │   ├── agents/           # Multi-agent LLM analysis & prompts
│   │   ├── ai/               # Transcription, diarization, OCR & chunking
│   │   ├── chat/             # Meeting Q&A and conversation service
│   │   ├── rag/              # Vector search, context building & reranking
│   │   ├── meeting_service.py
│   │   └── processing_service.py
│   ├── celery_app.py         # Celery task queue definition
│   ├── config.py             # Pydantic Settings & environment config
│   ├── main.py               # FastAPI entrypoint
│   └── tasks.py              # Background processing tasks
│
├── frontend/                 # Next.js 16 Application
│   ├── src/
│   │   ├── app/              # App Router routes ((app), (auth), api)
│   │   ├── components/       # Reusable components
│   │   │   ├── auth/         # Auth forms & route protection
│   │   │   ├── dashboard/    # Dashboard widgets & meeting progress
│   │   │   ├── layout/       # Sidebar, header, navigation & menus
│   │   │   └── ui/           # Design system & shadcn UI primitives
│   │   ├── contexts/         # React Contexts (AuthContext, ThemeContext)
│   │   ├── hooks/            # Custom React hooks
│   │   ├── lib/              # Axios instance & utility helpers
│   │   ├── services/         # Client-side API service layer
│   │   └── types/            # TypeScript interfaces & definitions
│   ├── public/               # Static assets & brand logos
│   └── package.json
│
├── alembic/                  # Database schema migrations
├── Docs/                     # Architecture, PRD, API docs & implementation guides
├── STARTUP_GUIDE.md          # Step-by-step local development setup guide
└── docker-compose.yml        # Local infrastructure (Redis, etc.)
```

---

## Getting Started

Refer to the [Startup Guide](file:///STARTUP_GUIDE.md) for full setup instructions:

1. **Start Infrastructure:**
   ```bash
   docker-compose up -d redis
   ```

2. **Run Backend (FastAPI):**
   ```bash
   .\venv\Scripts\Activate.ps1
   uvicorn backend.main:app --reload
   ```

3. **Run Celery Worker:**
   ```bash
   celery -A backend.celery_app worker --loglevel=info --pool=solo
   ```

4. **Run Frontend:**
   ```bash
   cd frontend
   npm run dev
   ```

Frontend will be accessible at [http://localhost:3000](http://localhost:3000) and API documentation at [http://localhost:8000/docs](http://localhost:8000/docs).

---

## Documentation

Detailed specifications and architectural guides are available in the [`Docs/`](file:///Docs/) directory:
- [System Architecture](file:///Docs/Architecture.md)
- [Product Requirements (PRD)](file:///Docs/PRD.md)
- [API Documentation](file:///Docs/api.md)
- [Frontend Redesign Handoff](file:///Docs/FRONTEND_REDESIGN_HANDOFF.md)
- [Frontend Performance Guide](file:///Docs/FRONTEND_PERFORMANCE_GUIDE.md)