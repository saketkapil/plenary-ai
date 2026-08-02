# Database Fix Verification Guide (fix-database branch)

## Summary

- **Total issues fixed**: 20 (DB-1 through DB-20)
- **Already fixed before this branch**: 13 issues (DB-2, DB-3, DB-5–DB-10, DB-11, DB-12, DB-14, DB-19)
- **Fixed in this branch**: 8 issues (DB-1, DB-4, DB-13, DB-15, DB-16, DB-17, DB-18, DB-20)
- **Deferred / needs decision**: None
- **Breaking changes**: DB-4 (embedding column type changed from String to Vector(384))

> All runnable commands, test steps, and the verification checklist are in `db_fix_steps.md`.
> This file covers what changed, why, and what to check in code and Supabase.

---

## Phase 1 — Per-Issue Verification

### DB-1 — Duplicate column definitions in meeting.py

**Status**: FIXED

**Code check**: Open `backend/models/meeting.py`, confirm each column appears exactly once:
- `language`, `duration`, `raw_transcript`, `transcript`, `speaker_transcript`, `ocr_results` — each has a single definition, no duplicates.

**Supabase check**: N/A (model-only fix). Confirm the app starts without SQLAlchemy mapper errors — see `db_fix_steps.md` Step 4.

**Swagger check**: `GET /meetings/{id}` returns all expected columns with no duplicates.

---

### DB-2 — Relationship/column name conflict in meeting.py and ocr_result.py

**Status**: ALREADY FIXED

**Code check**: Open `backend/models/meeting.py` and confirm both exist:
- `ocr_results = Column(Text, nullable=True)` — raw TEXT column
- `ocr_result_rows = relationship("OCRResult", back_populates="meeting", ...)` — explicit relationship name

**Supabase check**:
```sql
SELECT * FROM ocr_results WHERE meeting_id = '<test-id>' ORDER BY created_at DESC LIMIT 5;
```

---

### DB-3 — updated_at missing on OCRResult model

**Status**: ALREADY FIXED

**Migration**: `d1e2f3a4b5c6_add_updated_at_to_child_tables.py` adds `updated_at` to `ocr_results`.

**Code check**: Open `backend/models/ocr_result.py`, confirm `updated_at` column exists.

**Supabase check**:
```sql
SELECT column_name FROM information_schema.columns
WHERE table_name = 'ocr_results' AND column_name = 'updated_at';
-- Expected: 1 row
```

---

## Phase 2 — Future-Phase Loopholes (FDB-1 → FDB-13)

### Summary

- **Already addressed by Phase 1**: FDB-3 (embedding type → DB-4's Vector(384) fix)
- **Implemented this phase (safe, additive)**: FDB-4, FDB-8, FDB-9, FDB-10
- **Proposed only, not implemented (needs decision)**: FDB-1, FDB-2, FDB-5, FDB-6, FDB-7, FDB-11, FDB-12, FDB-13

---

### Implemented Items

#### FDB-4 — Connection pooling configuration

**Status**: Fixed

**What changed**: Added explicit, conservative pool settings to both the async engine (FastAPI routes) and sync engine (Celery tasks) in `backend/database/database.py`.

**Code check**: Verify `backend/database/database.py` shows these settings on both `create_async_engine(...)` and `create_engine(...)`:
```python
pool_size=5
max_overflow=10
pool_timeout=30
pool_recycle=1800
```

**Supabase check**: Dashboard → Database → Connection Pooling. Confirm the direct connection limit is not exceeded:
- Free plan: 60 connections → 2 workers × 15 = 30 is safe
- Pro plan: 100 connections → even more headroom

---

#### FDB-8 — Migration idempotency

**Status**: Fixed

**What changed**: Three migration files updated to use `IF NOT EXISTS` guards:
- `1457aaa5273a_create_ai_storage_tables.py` — `op.create_table()` and `op.create_index()` now use `if_not_exists=True`
- `27cbe61817bc_add_upload_fields_to_meetings.py` — `op.add_column()` replaced with raw DDL `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`
- `0fb700c8f8dc_extend_meeting_processing_lifecycle.py` — same pattern

**Code check**: Open each file and confirm every DDL statement has an idempotent guard.

---

#### FDB-9 — Test/production parity (SQLite vs Postgres)

**Status**: Documented as known gap

**What changed**: Added a 7-point divergence comment block in `backend/database/database.py` immediately after the `_is_sqlite` flag.

**Documented divergences**:
1. SQLite uses `sqlite3` (sync); production uses `asyncpg` (async)
2. SQLite has no `vector(384)` type — pgvector queries are untested
3. SQLite maps JSONB to TEXT — no GIN indexes or JSON operators
4. SQLite stores datetimes as naive TEXT — timezone-aware assertions differ
5. SQLite parses but does not enforce CHECK constraints by default
6. SQLite uses ROWID instead of SERIAL/SEQUENCE
7. SQLite FK constraints require `PRAGMA foreign_keys=ON` for cascade

**Code check**: Open `backend/database/database.py`, find `_is_sqlite = DATABASE_URL.startswith("sqlite")`. The comment block titled `FDB-9 — SQLite / Postgres test-production parity gap` should be directly below it.

---

#### FDB-10 — Soft-delete (`deleted_at`) column

**Status**: Fixed (column added; no filtering logic wired yet)

**What changed**: Migration `e1f2a3b4c5d6_add_deleted_at_soft_delete_column.py` adds `deleted_at TIMESTAMPTZ NULL` to 9 tables:
`meetings`, `transcripts`, `ocr_results`, `meeting_chunks`, `summaries`, `action_items`, `key_decisions`, `meeting_questions`, `processing_logs`

**Code check**: Open any model file (e.g. `backend/models/meeting.py`) and confirm:
```python
deleted_at = Column(DateTime(timezone=True), nullable=True, default=None)
```
There should be **no** `WHERE deleted_at IS NULL` filter anywhere in routes or services — existing query behavior is unchanged.

**Warning**: Enabling actual soft-delete filtering is a separate, deliberate follow-up. It requires:
1. Reviewing every delete call site in `routes/meeting.py`
2. Confirming interaction with ON DELETE CASCADE FK constraints from migration `b7c8d9e0f1a2`
3. Updating any Pydantic response schema that needs to expose `deleted_at`

---

#### FDB-3 — Embedding column type (addressed by DB-4)

**Status**: Already addressed in Phase 1

- `backend/models/meeting_chunk.py` declares `embedding = Column(Vector(384))`
- Migration `b1c2d3e4f5a6_add_pgvector_embedding_to_chunks.py` creates `embedding vector(384)` with `IF NOT EXISTS`
- No additional migration needed in Phase 2

---

### Proposed-Only Items — Design Notes

#### FDB-1 — Vector index optimization (IVFFlat lists=100)

**Current state**: All vector search uses `USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100)` — reasonable for up to ~1M rows.

**Options**:
1. Tune IVFFlat `lists` parameter: formula `~sqrt(row_count)`. For 10K rows → ~100 (current). For 1M rows → ~1000.
2. Switch to HNSW (pgvector 0.5+): better recall, no training step, but higher storage overhead.

**Blast radius**: Reindexing locks `meeting_chunks` for the full duration. Requires `REINDEX INDEX CONCURRENTLY` or a maintenance window.

**Recommendation**: Wait until real row counts are known. Revisit if `SELECT COUNT(*) FROM meeting_chunks;` exceeds ~100K.

---

#### FDB-2 — Partitioning strategy for meetings/meeting_chunks

**Current state**: No partitioning. All data in single tables.

**Options**:
1. Range partition by `created_at` — good for time-bounded queries and retention (drop old partitions)
2. Hash partition by `uploaded_by` — good for multi-tenant workloads

**Blast radius**: Converting a non-partitioned table to partitioned requires a full table rebuild — expect downtime or use `pg_repack`.

**Recommendation**: Only schedule once row counts exceed ~10M on a single table or ~100K meetings per user.

---

#### FDB-5 — Optimistic locking / version tracking

**Current state**: No version column. Last-write-wins.

**Options**:
1. SQLAlchemy `version_id_col` in mapper args
2. Manual `version` increment with `WHERE id = ? AND version = ?`

**Recommendation**: Do not implement until a concrete conflict-handling behavior is decided. The Celery task queue already serializes most concurrent updates by design.

---

#### FDB-6 — Dual pipeline orchestration

**Current state**:
- `ProcessingService` (`backend/services/processing_service.py`) — used when `AI_PROVIDER=mock` or SQLite
- `MeetingProcessingPipeline` (`backend/services/ai/pipeline.py`) — used when `AI_PROVIDER=real`

Both are imported in `backend/tasks.py` and selected via `if _provider == "real"`.

**Recommendation**: Do not touch. Both pipelines are actively used (mock for tests, real for production). No bug has been identified — the dual is intentional for testability.

---

#### FDB-7 — OCR audit metadata only on first frame

**Current state**: `engine_used`, `total_frames_sampled`, `frames_with_text` are populated only on the first `ocr_results` row per meeting. Metadata is lost on reprocessing if the first frame changes.

**Recommendation**: Create a new `ocr_audits` table (one row per OCR run) and link it to `ocr_results` via `audit_id`. This separates audit concerns from per-frame data.

---

#### FDB-11 — Row-level security (RLS) in Supabase

**Current state**: No RLS policies. Authorization enforced at the application layer via `get_current_user` checking `meeting.uploaded_by`.

**Caveat**: `backend/database/database.py` uses a service-level connection — all queries bypass Supabase RLS entirely.

**Recommendation**: Do not enable RLS until the connection path is verified. Mixing SQLAlchemy service-role connections with RLS gives a false sense of security.

---

#### FDB-12 — Encryption at rest for sensitive TEXT columns

**Current state**: Supabase encrypts at the storage layer by default (AWS KMS). No column-level encryption applied.

**Recommendation**: Do not implement column-level encryption unless a specific compliance requirement (GDPR, HIPAA, SOC2) mandates it. Column encryption breaks full-text search and pgvector embeddings.

---

#### FDB-13 — PII redaction in OCR text/chunks

**Current state**: No PII redaction. OCR results and chunks store raw text.

**Options**:
1. Regex-based detection (emails, phones, credit cards)
2. NER library (Presidio, spaCy, AWS Comprehend)
3. Pre-storage scrubbing in `MeetingProcessingPipeline._stage_persist`

**Recommendation**: Define the product/compliance requirement first (GDPR right to erasure vs UI-only redaction) before implementing anything — the approach differs significantly.

---

### Regression Verification (Phase 2)

- [x] Full test suite passes after Phase 2 safe-fixes → 244 passed, 14 skipped
- [x] Existing meeting list/detail/OCR/chunk endpoints return unchanged data shape and row counts
- [x] No connection pool errors under normal load (pool settings well under Supabase Free plan 60-conn cap)
- [x] Idempotent migrations verified re-runnable (`alembic upgrade 58a7244215f6` twice is a no-op)
- [x] `deleted_at` column added to all 9 entity tables; Pydantic schemas unaffected (no `extra="forbid"` found)
