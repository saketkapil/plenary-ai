# Plenary AI — API Reference

**Version:** 1.0  
**Date:** 2026-08-08  
**Base URL:** `http://localhost:8000`  
**Auth:** JWT in `Authorization: Bearer <token>` header

---

## Auth

### POST /register

**Auth required:** No  
**Purpose:** Create a new user  
**Request:**
```json
{
  "full_name": "string",
  "email": "user@example.com",
  "password": "string"
}
```
**Response:**
```json
{
  "id": 1,
  "full_name": "string",
  "email": "user@example.com",
  "created_at": "2026-08-08T10:00:00Z"
}
```
**Errors:** 400 (email already registered)

**Used by:** Dev 1 — Authentication module

---

### POST /login

**Auth required:** No  
**Purpose:** Login and receive JWT  
**Request:**
```json
{
  "email": "user@example.com",
  "password": "string"
}
```
**Response:**
```json
{
  "access_token": "string",
  "token_type": "bearer"
}
```
**Errors:** 401 (invalid email or password)

**Used by:** Dev 1 — Authentication module

---

### GET /me

**Auth required:** Yes  
**Purpose:** Get current user profile  
**Response:**
```json
{
  "id": 1,
  "full_name": "string",
  "email": "user@example.com",
  "created_at": "2026-08-08T10:00:00Z"
}
```
**Errors:** 401 (not authenticated)

**Used by:** Dev 1 — Authentication module

---

## Meetings

### POST /meetings

**Auth required:** Yes  
**Purpose:** Create a new meeting  
**Request:**
```json
{
  "title": "string",
  "description": "string | null"
}
```
**Response:**
```json
{
  "id": 1,
  "title": "string",
  "description": "string | null",
  "uploaded_by": 1,
  "status": "uploaded",
  "progress": 0,
  "created_at": "2026-08-08T10:00:00Z",
  "updated_at": "2026-08-08T10:00:00Z"
}
```
**Errors:** 401, 403

**Used by:** Dev 1 — Meeting Management

---

### GET /meetings

**Auth required:** Yes  
**Purpose:** List user's meetings (paginated)  
**Query params:** `skip=0`, `limit=100`  
**Response:**
```json
[
  {
    "id": 1,
    "title": "string",
    "status": "uploaded",
    "progress": 0,
    "file_size": 1024,
    "mime_type": "video/mp4",
    "created_at": "2026-08-08T10:00:00Z",
    "updated_at": "2026-08-08T10:00:00Z"
  }
]
```
**Errors:** 401, 403

**Used by:** Dev 1 — Dashboard, Meeting Management

---

### GET /meetings/{id}

**Auth required:** Yes  
**Purpose:** Get meeting details  
**Response:**
```json
{
  "id": 1,
  "title": "string",
  "description": "string | null",
  "uploaded_by": 1,
  "file_key": "string | null",
  "file_size": 1024 | null,
  "mime_type": "string | null",
  "status": "uploaded",
  "progress": 0,
  "error_message": "string | null",
  "processing_started_at": "2026-08-08T10:00:00Z | null",
  "processing_completed_at": "2026-08-08T10:00:00Z | null",
  "language": "string | null",
  "duration": 123.4 | null,
  "raw_transcript": "string | null",
  "transcript": "string | null",
  "speaker_transcript": "string | null",
  "created_at": "2026-08-08T10:00:00Z",
  "updated_at": "2026-08-08T10:00:00Z"
}
```
**Errors:** 401, 403, 404

**Used by:** Dev 1 — Meeting Management, Dev 2 — All AI pages

---

### PUT /meetings/{id}

**Auth required:** Yes  
**Purpose:** Update meeting title/description  
**Request:**
```json
{
  "title": "string | null",
  "description": "string | null"
}
```
**Response:** Same as GET /meetings/{id}

**Errors:** 401, 403, 404

**Used by:** Dev 1 — Meeting Management

---

### DELETE /meetings/{id}

**Auth required:** Yes  
**Purpose:** Delete a meeting and its file  
**Response:** 204 No Content

**Errors:** 401, 403, 404

**Used by:** Dev 1 — Meeting Management

---

### POST /meetings/{id}/upload

**Auth required:** Yes  
**Purpose:** Upload a file to a meeting (mp3, wav, mp4, m4a, pdf)  
**Form-data:** `file: File`  
**Response:**
```json
{
  "id": 1,
  "title": "string",
  "description": "string | null",
  "uploaded_by": 1,
  "file_key": "string",
  "file_size": 1024,
  "mime_type": "video/mp4",
  "status": "uploaded",
  "progress": 0,
  "created_at": "2026-08-08T10:00:00Z",
  "updated_at": "2026-08-08T10:00:00Z"
}
```
**Errors:** 400 (file already exists), 401, 403, 404

**Used by:** Dev 1 — Meeting Management

---

### GET /meetings/{id}/download

**Auth required:** Yes  
**Purpose:** Get signed URL for downloading meeting file  
**Response:**
```json
{
  "download_url": "string",
  "expires_in": 3600
}
```
**Errors:** 400 (no file), 401, 403, 404

**Used by:** Dev 1 — Meeting Management

---

### POST /meetings/{id}/reprocess

**Auth required:** Yes  
**Purpose:** Re-run AI pipeline for a meeting  
**Response:** Same as GET /meetings/{id}

**Errors:** 400 (no file), 401, 403, 404

**Used by:** Dev 1 — Meeting Management

---

### GET /meetings/{id}/result

**Auth required:** Yes  
**Purpose:** Get AI pipeline output (transcript, OCR, language, duration)  
**Response:**
```json
{
  "meeting_id": 1,
  "status": "completed",
  "language": "en",
  "duration": 123.4,
  "raw_transcript": "string | null",
  "transcript": "string | null",
  "speaker_transcript": [],
  "ocr_results": []
}
```
**Errors:** 409 (not complete), 401, 403, 404

**Used by:** Dev 2 — Transcript, Intelligence pages

---

### GET /meetings/{id}/chunks

**Auth required:** Yes  
**Purpose:** Get semantic chunks with embeddings  
**Response:**
```json
{
  "meeting_id": 1,
  "chunks": [
    {
      "id": 1,
      "meeting_id": 1,
      "chunk_index": 0,
      "text": "string",
      "speaker": "string | null",
      "start_time": 0.0,
      "end_time": 30.0,
      "embedding_status": "pending",
      "embedding": [384 floats] | null,
      "created_at": "2026-08-08T10:00:00Z"
    }
  ],
  "total": 1
}
```
**Errors:** 401, 403, 404

**Used by:** Dev 2 — Transcript, Chat, Speaker Insights pages

---

## Processing

### POST /meetings/{id}/process

**Auth required:** Yes  
**Purpose:** Enqueue meeting processing  
**Response:**
```json
{
  "meeting_id": 1,
  "task_id": "string",
  "status": "queued",
  "message": "Meeting processing enqueued"
}
```
**Errors:** 400 (already processing/queued, no file), 401, 403, 404

**Used by:** Dev 1 — Meeting Management

---

### GET /meetings/{id}/status

**Auth required:** Yes  
**Purpose:** Poll processing status  
**Response:**
```json
{
  "meeting_id": 1,
  "status": "queued",
  "progress": 0,
  "started_at": "2026-08-08T10:00:00Z | null",
  "completed_at": "2026-08-08T10:00:00Z | null",
  "error_message": "string | null",
  "retry_count": 0,
  "last_retry_at": "2026-08-08T10:00:00Z | null"
}
```
**Errors:** 401, 403, 404

**Used by:** Dev 1 — Processing Monitor

---

### POST /meetings/{id}/retry

**Auth required:** Yes  
**Purpose:** Retry a FAILED meeting  
**Response:**
```json
{
  "meeting_id": 1,
  "task_id": "string",
  "status": "queued",
  "retry_count": 1,
  "message": "Meeting retry enqueued"
}
```
**Errors:** 400 (not FAILED, no file, max retries reached), 401, 403, 404

**Used by:** Dev 1 — Processing Monitor

---

### GET /meetings/{id}/logs

**Auth required:** Yes  
**Purpose:** Get processing logs  
**Response:**
```json
{
  "meeting_id": 1,
  "logs": [
    {
      "id": 1,
      "meeting_id": 1,
      "stage": "task_started",
      "message": "string",
      "log_level": "info",
      "created_at": "2026-08-08T10:00:00Z"
    }
  ],
  "total": 1
}
```
**Errors:** 401, 403, 404

**Used by:** Dev 1 — Processing Monitor

---

### GET /meetings/{id}/transcript

**Auth required:** Yes  
**Purpose:** Get transcript segments  
**Response:**
```json
{
  "meeting_id": 1,
  "segments": [],
  "total": 0
}
```
**Errors:** 401, 403, 404

**Used by:** Dev 2 — Transcript page

---

### GET /meetings/{id}/ocr

**Auth required:** Yes  
**Purpose:** Get OCR results  
**Response:**
```json
{
  "meeting_id": 1,
  "regions": [],
  "total": 0
}
```
**Errors:** 401, 403, 404

**Used by:** Dev 2 — Intelligence page

---

### GET /meetings/{id}/summary

**Auth required:** Yes  
**Purpose:** Get meeting summaries  
**Response:**
```json
{
  "meeting_id": 1,
  "summaries": [],
  "total": 0
}
```
**Errors:** 401, 403, 404

**Used by:** Dev 2 — Intelligence page

---

### GET /meetings/{id}/action-items

**Auth required:** Yes  
**Purpose:** Get action items  
**Response:**
```json
{
  "meeting_id": 1,
  "action_items": [],
  "total": 0
}
```
**Errors:** 401, 403, 404

**Used by:** Dev 2 — Action Items page

---

### GET /meetings/{id}/key-decisions

**Auth required:** Yes  
**Purpose:** Get key decisions  
**Response:**
```json
{
  "meeting_id": 1,
  "key_decisions": [],
  "total": 0
}
```
**Errors:** 401, 403, 404

**Used by:** Dev 2 — Decisions page

---

### GET /meetings/{id}/questions

**Auth required:** Yes  
**Purpose:** Get Q&A pairs  
**Response:**
```json
{
  "meeting_id": 1,
  "questions": [],
  "total": 0
}
```
**Errors:** 401, 403, 404

**Used by:** Dev 2 — Intelligence page

---

## Intelligence

### POST /meetings/{id}/intelligence

**Auth required:** Yes  
**Purpose:** Run multi-agent AI pipeline  
**Request:**
```json
{
  "capabilities": ["summarizer", "action_item", "decision", "risk"]
}
```
**Response:**
```json
{
  "meeting_id": 1,
  "user_id": 1,
  "result": {
    "schema_version": "1.1",
    "summary": {
      "schema_version": "1.1",
      "executive_summary": "string",
      "detailed_summary": "string",
      "key_highlights": [],
      "discussion_points": [],
      "topic_summaries": [],
      "executive_brief": "string"
    },
    "action_items": {
      "schema_version": "1.0",
      "action_items": [],
      "total": 0
    },
    "decisions": {
      "schema_version": "1.0",
      "decisions": [],
      "total": 0
    },
    "risks": {
      "schema_version": "1.0",
      "risks": [],
      "total": 0,
      "critical_count": 0
    },
    "insights": {
      "schema_version": "1.1",
      "overall_sentiment": "neutral",
      "sentiment_shifts": [],
      "recurring_topics": [],
      "participation_note": "string",
      "meeting_effectiveness": "medium",
      "effectiveness_reason": "string",
      "key_tensions": []
    },
    "recommendations": {
      "schema_version": "1.1",
      "recommendations": [],
      "total": 0
    },
    "speaker_insights": {
      "schema_version": "1.1",
      "speakers": [],
      "total_speakers": 0,
      "dominant_speaker": "string | null",
      "participation_balance": "balanced"
    },
    "timeline": {
      "schema_version": "1.1",
      "events": [],
      "total": 0
    },
    "capabilities_run": ["summarizer", "action_item", "decision", "risk"],
    "errors": [],
    "partial": false
  }
}
```
**Errors:** 409 (not complete), 400 (no transcript), 401, 403, 404

**Used by:** Dev 2 — Intelligence, Speaker Insights, Timeline pages

---

### POST /meetings/{id}/qa

**Auth required:** Yes  
**Purpose:** Ask a question about a meeting (RAG + QA agent)  
**Query params:** `question=...`  
**Response:** Same as Intelligence result's `qa` field  
**Errors:** 409 (not complete), 400 (no embeddings), 401, 403, 404

**Used by:** Dev 2 — Chat, Intelligence pages

---

## Chat

### POST /meetings/{id}/chat

**Auth required:** Yes  
**Purpose:** Ask a question (non-streaming)  
**Request:**
```json
{
  "question": "string"
}
```
**Response:**
```json
{
  "answer": "string",
  "sources": [
    {
      "speaker": "string | null",
      "start_time": 0.0,
      "end_time": 30.0,
      "score": 0.85
    }
  ]
}
```
**Errors:** 400 (no embeddings), 409 (not complete), 401, 403, 404

**Used by:** Dev 2 — Chat page

---

### POST /meetings/{id}/chat/stream

**Auth required:** Yes  
**Purpose:** Ask a question (SSE streaming)  
**Request:**
```json
{
  "question": "string"
}
```
**Response:** SSE events:
```json
{ "type": "token", "content": "..." }
{ "type": "done", "sources": [...] }
data: [DONE]
```
**Errors:** 400 (no embeddings), 409 (not complete), 401, 403, 404

**Used by:** Dev 2 — Chat page

---

## Search

### GET /search

**Auth required:** Yes  
**Purpose:** Full-text search across meetings  
**Query params:** `q=...`, `skip=0`, `limit=20`  
**Response:**
```json
{
  "results": [
    {
      "id": 1,
      "title": "string",
      "description": "string | null",
      "status": "uploaded",
      "progress": 0,
      "created_at": "2026-08-08T10:00:00Z"
    }
  ],
  "total": 1,
  "query": "string"
}
```
**Errors:** 401

**Used by:** Dev 1 — Dashboard

---

### GET /meetings/filter

**Auth required:** Yes  
**Purpose:** Filter meetings by status/date  
**Query params:** `status=...`, `from_date=...`, `to_date=...`, `skip=0`, `limit=20`  
**Response:**
```json
{
  "results": [],
  "total": 0,
  "filters": {
    "status": "completed",
    "from_date": "2026-08-01T00:00:00Z",
    "to_date": "2026-08-08T23:59:59Z"
  }
}
```
**Errors:** 401

**Used by:** Dev 1 — Dashboard

---

## WebSocket & SSE

### WebSocket /ws/meetings/{id}?token=<jwt>

**Auth required:** Yes (JWT as query param)  
**Purpose:** Real-time processing progress  
**Message format (server → client):**
```json
{
  "event": "PROCESSING",
  "progress": 35,
  "meeting_id": 1,
  "error": null,
  "timestamp": "2026-08-08T10:00:00Z"
}
```
**Events:** PROCESSING, TRANSCRIBING, DIARIZING, OCR_COMPLETE, COMPLETED, SUMMARY_READY, EMBEDDING_COMPLETE, FAILED, TIMEOUT

**Used by:** Dev 1 — Processing Monitor

---

### GET /meetings/{id}/process/stream

**Auth required:** Yes  
**Purpose:** SSE streaming of processing progress  
**Response:** `text/event-stream` with:
```
event: PROCESSING
data: {"event":"PROCESSING","progress":35,"meeting_id":1,"error":null,"timestamp":"..."}

event: COMPLETED
data: {"event":"COMPLETED","progress":100,"meeting_id":1,"error":null,"timestamp":"..."}
```
**Used by:** Dev 1 — Processing Monitor

---

## Admin

All admin endpoints require `is_admin=true` on the current user.

### GET /admin/processing

**Auth required:** Yes (admin)  
**Purpose:** Processing dashboard stats  
**Response:**
```json
{
  "queued_count": 0,
  "processing_count": 0,
  "failed_count": 0,
  "retry_count": 0,
  "total_processed": 0
}
```
**Errors:** 401, 403 (not admin)

**Used by:** Dev 1 — Admin Dashboard

---

### GET /admin/cache

**Auth required:** Yes (admin)  
**Purpose:** Agent cache stats  
**Response:**
```json
{
  "total_entries": 0,
  "unique_meetings": 0,
  "unique_capabilities": 0,
  "cache_hit_count": 0,
  "cache_miss_count": 0,
  "hit_rate": 0.0
}
```
**Errors:** 401, 403 (not admin)

**Used by:** Dev 1 — Admin Dashboard

---

### GET /admin/workers

**Auth required:** Yes (admin)  
**Purpose:** Celery worker status  
**Response:**
```json
{
  "workers": [],
  "total_workers": 0,
  "queue_length": 0
}
```
**Errors:** 401, 403 (not admin)

**Used by:** Dev 1 — Admin Dashboard

---

### GET /admin/stats

**Auth required:** Yes (admin)  
**Purpose:** Platform aggregate statistics  
**Response:**
```json
{
  "total_users": 1,
  "total_meetings": 1,
  "total_processed": 0,
  "total_failed": 0,
  "total_tokens_used": 0,
  "total_cost_usd": 0.0,
  "avg_processing_time_seconds": 0.0
}
```
**Errors:** 401, 403 (not admin)

**Used by:** Dev 1 — Admin Dashboard

---

### GET /admin/models

**Auth required:** Yes (admin)  
**Purpose:** Configured AI models (read-only)  
**Response:**
```json
{
  "models": [
    {
      "model_name": "base",
      "model_type": "whisper",
      "configured": true,
      "description": "Whisper ASR model for transcription"
    },
    {
      "model_name": "sentence-transformers/all-MiniLM-L6-v2",
      "model_type": "embedding",
      "configured": true,
      "description": "Sentence transformer for semantic embeddings"
    },
    {
      "model_name": "llama-3.3-70b-versatile",
      "model_type": "llm",
      "configured": true,
      "description": "Groq LLM for summary and insights"
    }
  ]
}
```
**Errors:** 401, 403 (not admin)

**Used by:** Dev 1 — Admin Dashboard

---

## Analytics

### GET /analytics/models

**Auth required:** No  
**Purpose:** Model performance analytics  
**Response:**
```json
[
  {
    "model_name": "string",
    "call_count": 0,
    "avg_latency": 0.0,
    "avg_quality_score": 0.0,
    "last_used": "2026-08-08T10:00:00Z | null"
  }
]
```
**Notes:** Returns empty array until Model Router is integrated

**Used by:** Dev 1 — Admin Dashboard (not yet backed)

---

### GET /analytics/cache

**Auth required:** No  
**Purpose:** Agent cache analytics  
**Response:**
```json
{
  "total_entries": 0,
  "hit_count": 0,
  "miss_count": 0,
  "hit_rate": 0.0,
  "by_capability": {}
}
```
**Notes:** Returns zero data until AgentOutputCache is written

**Used by:** Dev 1 — Admin Dashboard (not yet backed)

---

### GET /analytics/tokens

**Auth required:** No  
**Purpose:** Token usage analytics  
**Response:**
```json
{
  "total_tokens": 0,
  "by_model": {},
  "by_agent": {},
  "latest_entry": "2026-08-08T10:00:00Z | null"
}
```
**Notes:** Returns zero data until Token Manager is integrated

**Used by:** Dev 1 — Admin Dashboard (not yet backed)

---

### GET /analytics/costs

**Auth required:** No  
**Purpose:** Cost tracking analytics  
**Response:**
```json
{
  "total_cost_usd": 0.0,
  "by_model": {},
  "by_user": {},
  "latest_entry": "2026-08-08T10:00:00Z | null"
}
```
**Notes:** Returns zero data until Cost Tracker is integrated

**Used by:** Dev 1 — Admin Dashboard (not yet backed)

---

## Config

### GET /config

**Auth required:** No  
**Purpose:** Get all config keys  
**Response:**
```json
{
  "config": {}
}
```
**Notes:** Returns empty until keys are PUT

---

### GET /config/{key}

**Auth required:** No  
**Purpose:** Get a specific config key  
**Response:**
```json
{
  "key": "top_k",
  "value": "5",
  "description": "Vector search top_k",
  "requires_restart": false
}
```
**Errors:** 404 (unknown key)

---

### PUT /config/{key}

**Auth required:** No  
**Purpose:** Update a config key  
**Request:**
```json
{
  "value": "string"
}
```
**Response:** Same as GET /config/{key}

**Errors:** 400 (invalid value), 404 (unknown key)

**Used by:** Dev 1 — Admin Dashboard

---

## Planned / Not Yet Implemented

The following endpoints are referenced in the roadmap but **do not exist** in the current codebase:

| Endpoint | Reason |
|---------|--------|
| `/internal/*` | Internal-only routes for AI worker layer (not exposed) |
| `/evaluation/*` | Evaluation dashboard (tables exist but no write path) |
| `/prompt-management/*` | Prompt versioning (not implemented) |
| `/model-router/*` | Dynamic model routing (tables exist but no write path) |

**Do not build frontend against these.** They will be added in Phase 4 AI Optimization & LLMOps.
