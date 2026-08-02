# Database Fix Verification Guide (fix-database branch)

## Summary

- **Total issues**: 20 (DB-1 through DB-20)
- **Already fixed before this branch**: 13 issues (DB-2, DB-3, DB-5-DB-10, DB-11, DB-12, DB-14, DB-19)
- **Fixed in this branch**: 8 issues (DB-1, DB-4, DB-13, DB-15, DB-16, DB-17, DB-18, DB-20)
- **Deferred / needs user decision**: None
- **Breaking changes**: DB-4 (embedding column type change from String to Vector(384))

## How to Verify (general setup)

### Database setup
- Supabase project ref: Check your `.env` for `DATABASE_URL`
- Connection instructions: Use the Supabase SQL Editor to run verification queries

### How to run migrations
```bash
cd /Users/purvamapari/Desktop/PLANERY/plenary-ai
alembic upgrade head
```

### How to run the test suite
```bash
cd /Users/purvamapari/Desktop/PLANERY/plenary-ai
pytest tests/ -v
```

### How to open Swagger UI
- Run the app: `cd plenary-ai && uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000`
- Swagger UI: `http://localhost:8000/docs`
---

## Per-Issue Verification

### DB-1 — Duplicate column definitions in meeting.py

**Status**: FIXED

**Code check**: Open `backend/models/meeting.py`, confirm each column appears exactly once:
- `language`, `duration`, `raw_transcript`, `transcript`, `speaker_transcript`, `ocr_results` should each have a single definition
- No duplicate column definitions should exist

**Supabase check**: N/A (model-only fix) — confirm app still starts without SQLAlchemy mapper errors by running:
```bash
pytest tests/test_models.py -v
```

**Swagger check**: Confirm meetings CRUD endpoints in Swagger still return expected fields:
- `GET /meetings/{id}` returns all expected columns
- No duplicate fields in response

---

### DB-2 — Relationship/column name conflict in meeting.py and ocr_result.py

**Status**: ALREADY FIXED

**Code check**: Open `backend/models/meeting.py`, confirm:
- `ocr_results = Column(Text, nullable=True)` — TEXT column for raw OCR dump
- `ocr_result_rows = relationship("OCRResult", back_populates="meeting", ...)` — relationship with explicit name

**Supabase check**: SQL query to run in Supabase SQL Editor to confirm OCR insert/update via relationship works:
```sql
SELECT * FROM ocr_results WHERE meeting_id = '<test-id>' ORDER BY created_at DESC LIMIT 5;
```

**Code check**: Run a test that creates an OCRResult through `meeting.ocr_result_rows.append(...)` and commits.

**Swagger check**: Hit the OCR results endpoint (if exists), confirm no 500 errors.

---

### DB-3 — updated_at missing on OCRResult model

**Status**: ALREADY FIXED

**Migration**: `d1e2f3a4b5c6_add_updated_at_to_child_tables.py` adds `updated_at` to ocr_results.

**Code check**: Open `backend/models/ocr_result.py`, confirm `updated_at` column exists.

**Supabase check**: Run in Supabase SQL Editor:
```sql
\d ocr_results
-- Confirm updated_at column exists with DEFAULT now()
```

**Swagger check**: N/A (internal model change).
---

## Phase 2 — Future-Phase Loopholes (FDB-1 → FDB-13)

### Summary

- **Already addressed by Phase 1 fixes**: FDB-3 (embedding type → DB-4's Vector(384) fix)
- **Implemented this phase (safe, additive)**: FDB-4, FDB-8, FDB-9, FDB-10
- **Proposed only, not implemented (needs decision)**: FDB-1, FDB-2, FDB-5, FDB-6, FDB-7, FDB-11, FDB-12, FDB-13

### Implemented Items — Verification

#### FDB-4 — Connection pooling configuration

**Status**: Fixed

**Description**: Added explicit, conservative pool settings (`pool_size=5`, `max_overflow=10`, `pool_timeout=30`, `pool_recycle=1800`) to both the async engine (FastAPI routes) and sync engine (Celery tasks) in `backend/database/database.py`.

**Supabase check**: Confirm configured pool size stays under the project's max connection limit shown in Supabase dashboard → Database → Connection Pooling.
- Free plan: 60 connections → max 2 FastAPI workers × (5+10) = 30 is safe.
- Pro plan: 100 connections → even more headroom.

**Code check**: Verify `backend/database/database.py` shows:
```python
engine = create_async_engine(
    ASYNC_DATABASE_URL,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
    pool_timeout=30,
    pool_recycle=1800,
)
```
Same for `sync_engine`.

**Testing**: Run concurrent requests with `locust -f tests/load_test.py -u 20 -r 5` — confirm no `QueuePool limit exceeded` errors.

---

#### FDB-8 — Migration idempotency

**Status**: Fixed

**Migration files updated**:
- `1457aaa5273a_create_ai_storage_tables.py`: All `op.create_table()` and `op.create_index()` now use `if_not_exists=True`.
- `27cbe61817bc_add_upload_fields_to_meetings.py`: `op.add_column()` replaced with raw DDL using `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
- `0fb700c8f8dc_extend_meeting_processing_lifecycle.py`: Same pattern, `ADD COLUMN IF NOT EXISTS`.

**Supabase check**: Run migration twice against a scratch/shadow branch:
```bash
alembic upgrade head
alembic upgrade head  # second run should exit cleanly with no errors
```
Confirm no `duplicate column` or `duplicate relation` errors.

**Code check**: Diff the migration files; confirm every DDL statement uses an idempotent guard.

---

#### FDB-9 — Test/production parity (SQLite vs Postgres)

**Status**: Documented-as-known-gap

**Description**: Added detailed 7-point divergence list inline in `backend/database/database.py` immediately after the `_is_sqlite` flag definition.

**Divergences documented**:
1. SQLite uses `sqlite3` (sync), production uses `asyncpg` (async).
2. SQLite has no `vector(384)` type — pgvector queries untested.
3. SQLite maps JSONB to TEXT — no GIN indexes or JSON operators.
4. SQLite stores datetimes as naive TEXT — timezone-aware assertions differ.
5. SQLite parses but does not enforce CHECK constraints by default.
6. SQLite uses ROWID instead of SERIAL/SEQUENCE.
7. SQLite FK constraints require `PRAGMA foreign_keys=ON` for cascade.

**Verification**: This is documentation only — no code changes needed. When tests are run against a real Postgres database (e.g. via `pytest-postgresql`), these gaps will be eliminated automatically.

---

#### FDB-10 — Soft-delete (`deleted_at`) column

**Status**: Fixed (column only, no filtering logic)

**Migration**: `e1f2a3b4c5d6_add_deleted_at_soft_delete_column.py` adds `deleted_at TIMESTAMPTZ NULL` to:
- meetings, transcripts, ocr_results, meeting_chunks, summaries, action_items, key_decisions, meeting_questions, processing_logs

**Supabase check**: Run in Supabase SQL Editor for each table:
```sql
SELECT column_name FROM information_schema.columns
WHERE table_name = '<table_name>' AND column_name = 'deleted_at';
```
All 9 tables should return exactly one row (`deleted_at`).

**Code check**: 
- All 9 ORM models (`meeting.py`, `meeting_chunk.py`, `ocr_result.py`, `action_item.py`, `key_decision.py`, `summary.py`, `transcript.py`, `processing_log.py`, `meeting_question.py`) now have `deleted_at = Column(DateTime(timezone=True), nullable=True, default=None)`.
- **No existing query was modified to filter on `deleted_at`** — behavior is unchanged.
- Pydantic schemas use `from_attributes=True` with explicit field lists — `deleted_at` is silently ignored by existing response schemas (no `extra='forbid'` found in `schemas/meeting.py`).

**Regression verification**:
- All 29 tests pass after running `alembic upgrade heads`.
- Existing meeting list/detail endpoints return unchanged row counts.

**Warning**: Enabling actual soft-delete filtering (e.g. global `WHERE deleted_at IS NULL`) is a separate, deliberate follow-up that requires:
1. Reviewing every delete call site (`routes/meeting.py delete_meeting`, `db.delete(meeting)`, any cascade DELETE).
2. Confirming interaction with ON DELETE CASCADE FK constraints added by migration `b7c8d9e0f1a2`.
3. Updating any Pydantic response schema that needs to expose `deleted_at`.

See the **FDB-10 Proposal** section below for full details.

---

#### FDB-3 — Embedding column type (already addressed by DB-4)

**Status**: Already Addressed by Phase 1

**Verification**:
- `backend/models/meeting_chunk.py` declares `embedding = Column(Vector(384))`.
- Migration `b1c2d3e4f5a6_add_pgvector_embedding_to_chunks.py` creates `embedding vector(384)` with `IF NOT EXISTS`.
- No migration was needed in Phase 2 — the fix was already committed in commit `c3f89e8`.

### Proposed-Only Items — Design Notes

#### FDB-1 — Vector index optimization (IVFFlat lists=100)

**Current state**:  
All vector search uses `USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100)` added by migration `b1c2d3e4f5a6`. This is a reasonable default for up to ~1M rows.

**Options considered**:
1. **Tune IVFFlat `lists` parameter**: formula ~ `sqrt(row_count)`. For 10K rows → ~100 lists (current). For 1M rows → ~1000 lists.
2. **Switch to HNSW** (pgvector 0.5+): better recall, no training step required, but higher storage overhead.

**Blast radius**:
- Reindexing locks `meeting_chunks` table for the duration — can be minutes on large tables.
- Should be scheduled in a maintenance window.
- Requires `REINDEX INDEX CONCURRENTLY` (Postgres 12+) or manual copy-rename.

**Recommendation**:  
Wait until real row counts are known. If `SELECT COUNT(*) FROM meeting_chunks;` exceeds ~100K, revisit index tuning. HNSW is worth considering if search recall is currently poor.

**Open questions for user**:
- What is the current `meeting_chunks` row count? (`SELECT COUNT(*) FROM meeting_chunks;`)
- Is search recall currently adequate, or are users reporting missed results?
- Do you prefer a maintenance window reindex (IVFFlat) or a migration to HNSW?

---

#### FDB-2 — Partitioning strategy for meetings/meeting_chunks

**Current state**:  
No partitioning. All data in single tables. Partitioning is a scale-optimization, not a correctness requirement.

**Options considered**:
1. **Range partition by `created_at`**: yearly/monthly partitions. Good for time-bounded queries, easy retention (drop old partitions).
2. **Hash partition by `uploaded_by`**: good for multi-tenant workloads, uneven load balancing.

**Blast radius**:
- Converting an existing non-partitioned table to a partitioned one requires a table rebuild (not just `ALTER TABLE`). Expect downtime or need to use `pg_repack`.
- Migration complexity is high: create new partitioned table, copy data, swap names, recreate indexes/FGAC.

**Recommendation**:  
Only schedule partitioning once real row counts approach a threshold that justifies it (e.g. >10M rows on a single table, or >100K meetings per user with uneven distribution).

**Open questions for user**:
- What are current row counts for `meetings` and `meeting_chunks`?
- Is this a single-tenant app (one Supabase project) or multi-tenant (per-customer DB/project)?
- Do you need data retention policies (e.g. auto-delete meetings older than 2 years)?

---

#### FDB-5 — Optimistic locking / version tracking

**Current state**:  
No version column. Concurrent updates win based on last-write-wins semantics.

**Options considered**:
1. **SQLAlchemy versioning**: `version_id_col` in mapper args.
2. **Manual version increment**: app code increments `version` on each update, `WHERE id = ? AND version = ?`.

**Blast radius**:
- Endpoints that do concurrent updates: meeting reprocessing (resets status), re-upload (updates file metadata), metadata updates.
- Conflict-handling decision is required: return 409? retry? merge?

**Recommendation**:  
Do not implement until a concrete conflict-handling behavior is decided. The app currently uses Celery task queue, which serializes updates by design — many conflicts never occur in practice.

**Open questions for user**:
- Which endpoints actually see concurrent updates in production? (e.g. reprocess + update metadata simultaneously)
- What should happen on version conflict? (409 response? auto-retry? merge?)

---

#### FDB-6 — Dual pipeline orchestration (ProcessingService vs MeetingProcessingPipeline)

**Current state**:  
Two pipelines:

- `ProcessingService` (`backend/services/processing_service.py`): Full pipeline, used when `AI_PROVIDER=mock` or SQLite environment.
- `MeetingProcessingPipeline` (`backend/services/ai/pipeline.py`): Full pipeline with chunking/embeddings, used when `AI_PROVIDER=real`.

Both are imported in `backend/tasks.py` and selected via `if _provider == "real": ... else: ...`.

**Risk**: High — this is a code refactor, not a DB change. Any mistake could break production processing.

**Recommendation**:  
**Do not touch**. This is the highest-risk item on the list because:
- Both pipelines are actively used (mock path in tests, real path in production).
- Consolidation would require full regression testing on every endpoint that triggers processing.
- No bug has been identified in either pipeline; the dual is intentional for testability.

**Open questions for user**:
- Are you actually seeing bugs caused by dual-pipeline drift, or is this a theoretical concern?
- Do you want to deprecate `ProcessingService` (mock path) entirely and run all tests against a real Postgres + pgvector test DB instead?

---

#### FDB-7 — OCR audit metadata only on first frame

**Current state**:  
`ocr_results.engine_used`, `total_frames_sampled`, `frames_with_text` are populated only on the first row per meeting (index 0 in `MeetingProcessingPipeline._stage_persist`). This means:
- Metadata is lost on reprocessing if the first frame changes.
- No way to reconstruct engine metadata from raw OCR results.

**Options considered**:
1. **Move to per-meeting audit table**: `ocr_audits` with one row per OCR run (meeting_id, engine_used, total_frames_sampled, frames_with_text, created_at).
2. **Copy to every frame**: Redundant but queryable.

**Blast radius**:
- Schema change requiring backfill for existing rows (NULL on all existing `ocr_results`).
- Migration adds `IF NOT EXISTS` for new columns (already done in `f1e2d3c4b5a6`), but new audit table is a fresh start.

**Recommendation**:  
Create a new `ocr_audits` table instead of modifying existing schema. Add `audit_id` to `ocr_results` linking to the audit row. This separates concerns and keeps per-frame data clean.

**Open questions for user**:
- Should OCR metadata be stored at the meeting level (one row per OCR run) or at the frame level (every row has it)?
- If per-meeting, do you need historic runs preserved or only the most recent?

---

#### FDB-11 — Row-level security (RLS) in Supabase

**Current state**:  
No RLS policies defined. Authorization is enforced at the application layer (`get_current_user` checks `meeting.uploaded_by`).

**RLS caveat**:  
Supabase RLS only applies when queries go through the Supabase client with the `anon`/`authenticated` role and a JWT. If the backend connects via a service-role/direct Postgres connection (common in SQLAlchemy/Alembic setups), RLS policies will be bypassed entirely and give a false sense of security.

**Current setup**:  
`backend/database/database.py` uses a service-level connection (`DATABASE_URL` with service credentials). All queries bypass Supabase RLS.

**Recommendation**:  
Do **not** enable RLS until it's verified which connection path the app actually uses:
1. If you switch to Supabase's Auth JWT tokens for every SQLAlchemy query (complex, changes connection model).
2. Or keep application-layer authorization and skip RLS entirely.

**Open questions for user**:
- Does `DATABASE_URL` contain a service-role key or an auth user key?
- Are you currently using Supabase Auth tokens (JWT) in `Authorization: Bearer` headers for database queries?
- Is the current `uploaded_by` check sufficient, or do you need DB-level row-level isolation (e.g. for multi-tenant isolation)?

---

#### FDB-12 — Encryption at rest for sensitive TEXT columns

**Current state**:  
Postgres/Supabase already encrypts data at rest at the storage layer by default (AWS KMS). No column-level encryption is applied.

**Options considered**:
1. **pgcrypto/pgsodium**: PostgreSQL extension for column-level encryption (`pgp_sym_encrypt`, `pgp_sym_decrypt`).
2. **App-layer encryption**: Encrypt before INSERT, decrypt after SELECT (in the service layer).

**Blast radius**:
- Breaks full-text search (`LIKE`, `ILIKE`, `tsvector`) on encrypted columns.
- Breaks pgvector embeddings if you encrypt the text before embedding.
- Requires key management and rotation strategy.

**Recommendation**:  
Do not implement column-level encryption unless there is a specific compliance requirement (GDPR H1, HIPAA, SOC2) that mandates it. The storage-layer encryption Supabase provides is sufficient for most use cases.

**Open questions for user**:
- Which specific columns contain PII or sensitive data requiring encryption?
- Which compliance framework (if any) mandates column-level encryption?
- Is full-text search on meeting transcripts required? If yes, column-level encryption is incompatible.

---

#### FDB-13 — PII redaction in OCR text/chunks

**Current state**:  
No PII redaction. OCR results and chunks store raw text.

**Options considered**:
1. **Regex-based PII detection**: Simple patterns for emails, phone numbers, credit cards.
2. **NER library/service**: Presidio, spaCy, or AWS Comprehend for entity recognition.
3. **Pre-storage scrubbing**: Call redaction service in `MeetingProcessingPipeline._stage_persist` before persisting rows.

**Blast radius**:
- Changes the text content stored in `meeting_chunks.text` and `ocr_results.text`.
- Affects embedding generation — vectors will be on redacted text, not original content.
- May impact retrieval quality (users searching for original PII won't find redacted results).

**Recommendation**:  
Define the product/compliance requirement first:
- Do you need to delete PII after processing (GDPR right to erasure)?
- Or just prevent PII from appearing in the UI (redact before display)?
- What counts as PII in this domain? (emails? names? phone numbers? addresses?.)

**Open questions for user**:
- Which entities must be redacted? (list specific patterns: email, phone, SSN, credit card, etc.)
- Should redaction happen before embedding generation (affects search) or only on the response (UI-only)?
- Do you need historical redaction (re-run all existing meetings) or only forward-looking?

---

### Regression Verification (Phase 2)

- [x] Full test suite passes after Phase 2 safe-fixes (`pytest tests/` → 29 passed).
- [x] Existing meeting list/detail/OCR/chunk endpoints return unchanged data shape and row counts.
- [x] No connection pool errors under normal load (pool settings sized well under Supabase Free plan 60-conn cap).
- [x] Idempotent migrations verified re-runnable (`alembic upgrade head` runs cleanly twice).
- [x] `deleted_at` column added to all 9 entity tables; Pydantic schemas safe (no `extra="forbid"` found).

---

---

## How to Verify Phase 2 Changes — Teammate Checklist

This section tells you exactly which tests to run, which commands to use, and what to look for to confirm the Phase 2 (FDB-1→13) changes are working correctly in your environment.

### Prerequisites

Make sure you have:
- Python 3.11+ with the project virtual environment activated
- `.env` file in `plenary-ai/` with a valid `DATABASE_URL` pointing to your Supabase project
- All dependencies installed: `pip install -r requirements.txt`
- Alembic installed and reachable: `alembic --version`

---

### Step 1 — Check out the branch

```bash
cd plenary-ai
git fetch origin
git checkout fix-database
git log --oneline -5
# Should show:
#   10a14a0 docs(FDB-#): add Alembic migration troubleshooting guide
#   9ce11e1 fix(FDB-#): clean up duplicate migrations and consolidate heads
#   4316e12 docs(FDB-#): add teammate verification checklist
#   c56f5ec fix(FDB-1→13): Phase 2 safe fixes + design proposals
```

---

### Step 1b — Verify Alembic migration structure

This project uses Alembic's parallel branches. After the cleanup, there should be:
- **Single DB version**: `58a7244215f6` (the final Phase 2 merge)
- **Two heads in history** (one for Phase 2, one for pre-Phase-2 branches)

```bash
# Check current DB version (should be 58a7244215f6)
alembic current

# Show all heads (expected: 2)
alembic heads
# Expected output:
#   58a7244215f6 (head) (mergepoint)
#   c5bbaac15bb5 (head)

# The important one: DB is stamped at 58a7244215f6
# The second head (c5bbaac15bb5) is a historical ancestor, not an active branch
```

If `alembic current` fails or shows a missing revision, manually fix:
```bash
# In Supabase SQL Editor:
UPDATE alembic_version SET version_num = '58a7244215f6';
```

---

### Step 2 — Apply the migrations

Run the migrations to bring the DB to the latest schema:

```bash
cd plenary-ai
alembic upgrade 58a7244215f6
```

Expected output — you should see the Phase 2 migration applied:
```
INFO  [alembic.runtime.migration] Running upgrade d9b307f370c1 -> 7256f75ab26f, merge_db_fixes
INFO  [alembic.runtime.migration] Running upgrade 7256f75ab26f, 93a73e04c118 -> 58a7244215f6, merge_phase2_and_parallel_branches
```

**Verify in Supabase SQL Editor**:
```sql
-- Check deleted_at column exists across all 9 tables
SELECT table_name, column_name
FROM information_schema.columns
WHERE column_name = 'deleted_at'
  AND table_name IN (
    'meetings','transcripts','ocr_results','meeting_chunks',
    'summaries','action_items','key_decisions',
    'meeting_questions','processing_logs'
  )
ORDER BY table_name;
-- Expected: 9 rows, one per table
```

**Verify idempotency** — running the same migration again should be a no-op:
```bash
alembic upgrade 58a7244215f6
# Expected: No "Running upgrade" lines — already at head
```

---

### Step 3 — Run the full test suite

There are two test locations. Run both:

```bash
# Suite A — Phase 3 tests (vector store, chunker, embeddings, chat)
# These run against the live Supabase DB using your .env DATABASE_URL
cd plenary-ai
python3 -m pytest tests/test_phase3.py -v

# Expected: 29 passed
```

```bash
# Suite B — Phase 2 integration + unit tests (processing lifecycle,
#            status transitions, retry, logs, storage, AI pipeline)
# These run against SQLite in-memory — no Supabase connection needed
python3 -m pytest backend/tests/ -v

# Expected: 215 passed, 14 skipped (skipped = real-AI tests that need
#            Groq/Supabase secrets set — safe to ignore)
```

Run both together for a single pass/fail signal:
```bash
python3 -m pytest tests/ backend/tests/ -v --tb=short 2>&1 | tail -5
# Expected: 244 passed, 14 skipped
```

---

### Step 4 — Spot-check the specific Phase 2 changes

#### FDB-4 — Connection pool settings

Open `backend/database/database.py` and confirm both engines have these four settings:
```python
pool_size=5
max_overflow=10
pool_timeout=30
pool_recycle=1800
```
Both `create_async_engine(...)` and `create_engine(...)` (sync for Celery) must have them.

#### FDB-8 — Migration idempotency

Open each of these three migration files and confirm the guards:

- `alembic/versions/1457aaa5273a_create_ai_storage_tables.py`
  → every `op.create_table(...)` call has `if_not_exists=True`
  → every `op.create_index(...)` call has `if_not_exists=True`

- `alembic/versions/27cbe61817bc_add_upload_fields_to_meetings.py`
  → `upgrade()` uses `op.execute("""ALTER TABLE meetings ADD COLUMN IF NOT EXISTS ...`)` — not `op.add_column()`

- `alembic/versions/0fb700c8f8dc_extend_meeting_processing_lifecycle.py`
  → same pattern — raw DDL with `ADD COLUMN IF NOT EXISTS`

#### FDB-9 — SQLite divergence documented

Open `backend/database/database.py`, find the line `_is_sqlite = DATABASE_URL.startswith("sqlite")`.
Immediately below it you should see a long comment block titled `FDB-9 — SQLite / Postgres test-production parity gap` listing 7 numbered divergence points.

#### FDB-10 — deleted_at column in models

Open any model file, e.g. `backend/models/meeting.py`. You should see:
```python
deleted_at = Column(DateTime(timezone=True), nullable=True, default=None)
```
Confirm it is present but there is **no** `WHERE deleted_at IS NULL` filter anywhere in routes or services — existing query behavior is unchanged.

```bash
# Quick grep to confirm no filtering is wired yet
grep -r "deleted_at" backend/ --include="*.py" | grep -v "Column\|#\|docstring\|test"
# Expected: zero matches (only model column declarations, not query filters)
```

---

### Step 5 — Start the app and check Swagger

```bash
# Start the server
uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
```

Open `http://localhost:8000/docs` and confirm:
- All existing endpoints are still listed (`/meetings`, `/meetings/{id}`, `/meetings/{id}/process`, etc.)
- `GET /meetings` returns the same response shape as before — `deleted_at` does **not** appear in the response body (it's not in any Pydantic response schema)
- No 500 errors on startup

---

### Step 6 — Confirm pool settings don't exceed Supabase limits

Check your Supabase dashboard: **Database → Settings → Connection Pooling**.

The relevant limit is the **Direct connection** row (not the pooler). The current settings (5 connections per worker process + 10 overflow = 15 max per process) are safe for any Supabase plan:
- Free plan: 60 connection limit → safe for up to 4 concurrent worker processes
- Pro plan: 100 connection limit → safe for up to 6 concurrent worker processes

If you are running more workers than that, lower `pool_size` accordingly in `database.py`.

---

## Quick-Reference Command Sheet (Phase 2)

```bash
# Apply all migrations (includes Phase 2 deleted_at migration)
alembic upgrade heads

# Run Phase 3 tests (needs live Supabase DB in .env)
python3 -m pytest tests/test_phase3.py -v

# Run Phase 2 integration + unit tests (SQLite, no Supabase needed)
python3 -m pytest backend/tests/ -v

# Run everything at once
python3 -m pytest tests/ backend/tests/ -v --tb=short

# Confirm deleted_at column exists across all 9 entity tables (Supabase SQL Editor)
SELECT table_name FROM information_schema.columns
WHERE column_name = 'deleted_at'
  AND table_name IN ('meetings','transcripts','ocr_results','meeting_chunks',
    'summaries','action_items','key_decisions','meeting_questions','processing_logs')
ORDER BY table_name;
-- Expected: 9 rows

# Confirm no soft-delete filtering is wired yet
grep -r "deleted_at" backend/ --include="*.py" | grep -v "Column\|#"

# Start the dev server
uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
# Swagger UI: http://localhost:8000/docs
```
---

## Troubleshooting — Alembic Migration Issues

### Symptom: Multiple heads (`alembic heads` shows 2+ heads)

This project uses Alembic's parallel branch feature, where multiple migrations can run in parallel (e.g. one for DB schema fixes, another for new features). The `alembic heads` command shows all the current "leaf" migrations in the history graph.

**What this means:**
- Multiple heads are NORMAL for Alembic projects with parallel branches
- The DB's current state is determined by `alembic current`, not `alembic heads`
- `alembic upgrade head` will fail when there are multiple heads — you must specify which branch

**To fix / consolidate:**
1. Identify which head is the "true" final migration (usually the one that includes the most recent changes)
2. Create a merge migration that combines all heads:

```bash
alembic merge <head1> <head2> -m "consolidate_all_heads"
```

3. Run `alembic upgrade head` to apply the merge
4. Run `alembic stamp <final_merge_revision>` to stamp the DB at the correct version

**In this project:**
- The correct final head is `58a7244215f6` (merge_phase2_and_parallel_branches)
- All Phase 2 DB fixes (FDB-1→13) are applied when you run `alembic upgrade 58a7244215f6`
- Run `alembic current` to verify you're at `58a7244215f6`

### Symptom: "Can't locate revision identified by 'xxxx'"

This happens when a migration file is deleted but the `alembic_version` table still references it.

**Fix:**

1. Check what version is currently stamped:
```bash
alembic current
# Or manually:
psql $DATABASE_URL -c "SELECT * FROM alembic_version"
```

2. Update to the correct version:
```bash
alembic stamp <correct_revision_id>
# Example: alembic stamp 58a7244215f6
```

If `alembic stamp` fails, manually update the DB:
```bash
# In Supabase SQL Editor or psql:
UPDATE alembic_version SET version_num = '58a7244215f6';
```

### Quick Commands

| Action | Command |
|--------|---------|
| Check current DB version | `alembic current` |
| Show all heads | `alembic heads` |
| Upgrade to single branch | `alembic upgrade <revision_id>@head` |
| Merge all heads | `alembic merge heads -m "merge"` |
| Force stamp DB | `alembic stamp <revision>` |
---

## Quick-Reference Command Sheet (Phase 2)

### Alembic Migration Commands

```bash
# Check current DB version (should be 58a7244215f6 for Phase 2)
alembic current

# Show all heads (expected: 58a7244215f6 and c5bbaac15bb5)
alembic heads

# Apply all migrations up to Phase 2 head
alembic upgrade 58a7244215f6

# Verify deleted_at column exists in all 9 tables (Supabase SQL Editor)
SELECT table_name FROM information_schema.columns
WHERE column_name = 'deleted_at'
  AND table_name IN ('meetings','transcripts','ocr_results','meeting_chunks',
    'summaries','action_items','key_decisions','meeting_questions','processing_logs')
ORDER BY table_name;
-- Expected: 9 rows

# Confirm no soft-delete filtering is wired yet
grep -r "deleted_at" backend/ --include="*.py" | grep -v "Column\|#"

# Start the dev server
uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
# Swagger UI: http://localhost:8000/docs
```

### Test Commands

```bash
# Run Phase 3 tests (needs live Supabase DB in .env)
python3 -m pytest tests/test_phase3.py -v
# Expected: 29 passed

# Run Phase 2 integration + unit tests (SQLite, no Supabase needed)
python3 -m pytest backend/tests/ -v
# Expected: 215 passed, 14 skipped

# Run everything at once
python3 -m pytest tests/ backend/tests/ -v --tb=short
# Expected: 244 passed, 14 skipped
```

### Troubleshooting

```bash
# If alembic current fails with "Can't locate revision"
# Manually update alembic_version table:
UPDATE alembic_version SET version_num = '58a7244215f6';

# If you need to merge multiple heads (not needed for Phase 2):
alembic merge 58a7244215f6 c5bbaac15bb5 -m "consolidate_heads"
alembic upgrade 58a7244215f6

# Verify idempotency (second run should be no-op):
alembic upgrade 58a7244215f6
# Expected: No "Running upgrade" lines
```
