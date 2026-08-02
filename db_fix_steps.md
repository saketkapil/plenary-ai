# Teammate Checklist — fix-database branch

Run every step in order. Expected output is shown after each command.

---

## Prerequisites

Before starting, confirm you have:
- Python 3.11+ with the project virtual environment activated
- `.env` in `plenary-ai/` with a valid `DATABASE_URL` pointing to your Supabase project
- All dependencies installed:
  ```bash
  cd /Users/purvamapari/Desktop/PLANERY/plenary-ai
  pip install -r requirements.txt
  ```
- Alembic reachable:
  ```bash
  alembic --version
  # Expected: alembic 1.18.x
  ```

---

## Step 1 — Check out the branch

```bash
cd /Users/purvamapari/Desktop/PLANERY/plenary-ai
git fetch origin
git checkout fix-database
git log --oneline -5
```
Expected:
```
167ddf8 (HEAD -> fix-database) docs(FDB-#): append verification checklist to db_fix_steps.md
518ea3b docs(FDB-#): update verification checklist with Alembic migration cleanup
10a14a0 docs(FDB-#): add Alembic migration troubleshooting guide
9ce11e1 fix(FDB-#): clean up duplicate migrations and consolidate heads
c56f5ec fix(FDB-1→13): Phase 2 safe fixes + design proposals
```

---

## Step 2 — Check and apply migrations

```bash
# Check the current DB version
alembic current
```
Expected:
```
58a7244215f6 (head) (mergepoint)
```

```bash
# Show all heads (two heads is normal for this project)
alembic heads
```
Expected:
```
58a7244215f6 (head) (mergepoint)
c5bbaac15bb5 (head)
```

```bash
# Apply migrations up to the Phase 2 head
alembic upgrade 58a7244215f6
```
Expected (first run):
```
INFO  [alembic.runtime.migration] Running upgrade d9b307f370c1 -> 7256f75ab26f, merge_db_fixes
INFO  [alembic.runtime.migration] Running upgrade 7256f75ab26f, 93a73e04c118 -> 58a7244215f6, merge_phase2_and_parallel_branches
```

**Verify idempotency** — run again, should be a no-op:
```bash
alembic upgrade 58a7244215f6
# Expected: no "Running upgrade" lines
```

**Verify in Supabase SQL Editor** — confirm `deleted_at` was added to all 9 tables:
```sql
SELECT table_name, column_name
FROM information_schema.columns
WHERE column_name = 'deleted_at'
  AND table_name IN (
    'meetings', 'transcripts', 'ocr_results', 'meeting_chunks',
    'summaries', 'action_items', 'key_decisions',
    'meeting_questions', 'processing_logs'
  )
ORDER BY table_name;
-- Expected: 9 rows, one per table
```

---

## Step 3 — Run the full test suite

```bash
# Suite A — Phase 3 tests (vector store, chunker, embeddings, chat)
# Runs against live Supabase DB using DATABASE_URL from .env
python3 -m pytest tests/test_phase3.py -v
# Expected: 29 passed
```

```bash
# Suite B — Phase 2 integration + unit tests
# Runs against SQLite in-memory — no Supabase connection needed
python3 -m pytest backend/tests/ -v
# Expected: 215 passed, 14 skipped
# (skipped = real-AI tests requiring Groq/Supabase secrets — safe to ignore)
```

```bash
# Both suites together — single pass/fail signal
python3 -m pytest tests/ backend/tests/ -q --tb=short 2>&1 | tail -5
# Expected: 244 passed, 14 skipped
```

---

## Step 4 — Spot-check the Phase 2 code changes

### FDB-4 — Connection pool settings

```bash
grep -E "pool_size|max_overflow|pool_timeout|pool_recycle" backend/database/database.py
```
Expected — all 4 settings present for both async and sync engines:
```
    pool_size=5,
    max_overflow=10,
    pool_timeout=30,
    pool_recycle=1800,
```

### FDB-8 — Migration idempotency guards

Open each file and confirm the guards are in place:

- `alembic/versions/1457aaa5273a_create_ai_storage_tables.py`
  → every `op.create_table(...)` has `if_not_exists=True`
  → every `op.create_index(...)` has `if_not_exists=True`

- `alembic/versions/27cbe61817bc_add_upload_fields_to_meetings.py`
  → `upgrade()` uses `op.execute("ALTER TABLE meetings ADD COLUMN IF NOT EXISTS ...")`

- `alembic/versions/0fb700c8f8dc_extend_meeting_processing_lifecycle.py`
  → same pattern — raw DDL with `ADD COLUMN IF NOT EXISTS`

### FDB-9 — SQLite divergence documented

Open `backend/database/database.py`, find:
```python
_is_sqlite = DATABASE_URL.startswith("sqlite")
```
Immediately below it should be a comment block titled `FDB-9 — SQLite / Postgres test-production parity gap` listing 7 numbered divergence points.

### FDB-10 — deleted_at column, no filtering

```bash
# Confirm deleted_at exists in models
grep -r "deleted_at" backend/models/ --include="*.py"
# Expected: one "deleted_at = Column(...)" line per model file (9 files)
```

```bash
# Confirm no filtering is wired anywhere
grep -r "deleted_at" backend/ --include="*.py" | grep -v "Column\|#\|test"
# Expected: zero matches
```

---

## Step 5 — Start the app and check Swagger

```bash
uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
```

Open `http://localhost:8000/docs` and confirm:
- All existing endpoints are listed (`/meetings`, `/meetings/{id}`, `/meetings/{id}/process`, etc.)
- `GET /meetings` response shape is unchanged — `deleted_at` does **not** appear (not in any Pydantic response schema)
- No 500 errors on startup

---

## Step 6 — Confirm pool settings against Supabase limits

Check Supabase dashboard: **Database → Settings → Connection Pooling**.

Current settings (5 + 10 overflow = 15 max per process) are safe for all plans:
- Free plan: 60 connection limit → safe for up to 4 concurrent workers
- Pro plan: 100 connection limit → safe for up to 6 concurrent workers

If running more workers than that, lower `pool_size` in `backend/database/database.py` accordingly.

---

## Troubleshooting — Alembic Migration Issues

### Multiple heads after pulling

Two heads (`58a7244215f6` and `c5bbaac15bb5`) are **normal** for this project. `alembic upgrade head` will fail with multiple heads — always use the explicit revision ID:

```bash
alembic upgrade 58a7244215f6
```

If a pull introduces a third head (e.g. from Phase 6 migrations), create a merge:
```bash
alembic merge heads -m "consolidate_all_heads"
alembic upgrade head
alembic current
```

### "Can't locate revision identified by 'xxxx'"

Happens when a migration file was removed but `alembic_version` still references it.

```bash
alembic current
# or check directly:
psql $DATABASE_URL -c "SELECT * FROM alembic_version"
```

Fix by stamping the correct revision:
```bash
alembic stamp 58a7244215f6
```

If `alembic stamp` also fails, update the table manually in Supabase SQL Editor:
```sql
UPDATE alembic_version SET version_num = '58a7244215f6';
```

### Quick Alembic command reference

| Action | Command |
|--------|---------|
| Check current DB version | `alembic current` |
| Show all heads | `alembic heads` |
| Upgrade to Phase 2 head | `alembic upgrade 58a7244215f6` |
| Merge multiple heads | `alembic merge heads -m "merge"` |
| Force stamp DB version | `alembic stamp <revision>` |

---

## After Pulling New Code (Merge Scenario)

If you pull `main` or `fix-database` after completing Phase 6, run these steps **before** starting the app or running tests.

### 1 — Reinstall dependencies

```bash
pip install -r requirements.txt
```
`requirements.txt` may have new packages (Phase 6 evaluation libraries, RAGAS/DeepEval, OpenTelemetry exporters, etc.).

### 2 — Resolve Alembic heads and apply migrations

```bash
alembic heads
# If 3+ heads appear (Phase 6 migrations + fix-database both branched from same parent):
alembic merge heads -m "merge_phase6_and_fix_database"
alembic upgrade head
alembic current
```

If `alembic upgrade head` fails with "Can't locate revision":
```bash
# Replace <revision> with the ID printed by "alembic merge heads" above
alembic stamp <revision>
alembic upgrade head
```

### 3 — Check for new .env variables

```bash
grep -E "^(DATABASE_URL|REDIS_URL|GROQ_API_KEY|GROQ_MODEL|WHISPER_MODEL|AI_PROVIDER|SUPABASE_URL|SUPABASE_KEY|MAX_TRANSCRIPT_CHARS|CELERY_MAX_RETRIES)" .env
```
Confirm every key is present. If any are missing, add them — do **not** commit secrets to git.

Required variables introduced in Phase 5/6:

| Variable | Example value | Purpose |
|---|---|---|
| `REDIS_URL` | `redis://localhost:6379/0` | Celery broker + pub/sub |
| `GROQ_API_KEY` | `gsk_...` | Groq LLM calls |
| `GROQ_MODEL` | `llama3-8b-8192` | Model selection |
| `WHISPER_MODEL` | `base` | Whisper model size |
| `AI_PROVIDER` | `real` or `mock` | Pipeline path selector |
| `MAX_TRANSCRIPT_CHARS` | `500000` | Transcript truncation limit |

### 4 — Re-run the full test suite

```bash
python3 -m pytest tests/ backend/tests/ -q --tb=short 2>&1 | tail -5
# Expected baseline: 244 passed, 14 skipped
# Phase 6 additions will push the count higher — that is expected
```

If tests fail:
1. Missing `.env` variable → add it (Step 3)
2. Missing package → `pip install -r requirements.txt` (Step 1)
3. New migration not applied → `alembic upgrade head` (Step 2)

### 5 — Confirm startup

```bash
uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
```
- No `ImportError` — all Phase 6 packages are installed
- No `KeyError` / `AttributeError` — all `.env` keys are set
- Swagger UI loads at `http://localhost:8000/docs`

---

## Known Conflict Zones (Phase 6 vs fix-database)

| File | Risk | Reason |
|---|---|---|
| `backend/services/ai/pipeline.py` | **High** | Phase 6 adds latency/token/cost instrumentation inside every `_stage_*` method |
| `backend/services/ai/real_adapter.py` | **High** | Phase 6.5 prompt engineering modifies `_SUMMARY_SYSTEM`, `_INSIGHTS_SYSTEM`, and `_call_groq()` |
| `requirements.txt` | **High** | Phase 6 adds evaluation packages; fix-database has pinned versions |
| `backend/tasks.py` | **Medium** | Phase 6.7 observability may add latency/cost decorators to the Celery task |
| `backend/models/meeting.py` | **Medium** | Phase 6 may add evaluation columns (e.g. `wer_score`, `eval_status`) |
| `alembic/versions/` | **Medium** | Phase 6 migrations branch from the same parent — requires a merge migration |
| `docker-compose.yml` | **Low** | Phase 6 may add a monitoring service (Prometheus/Grafana) |
| `backend/models/processing_log.py` | **Low** | Phase 6.7 may extend log levels or add fields |

**Resolving `pipeline.py` conflicts**:
- Keep Phase 6 instrumentation (latency tracking, token counting, cost logging)
- Keep fix-database error handling (DB-20 text length limits, OCR empty frame skipping, `safe_json_dumps`)
- Never remove either side's `_log()` calls — both are additive

**Resolving `requirements.txt` conflicts**:
- Keep both sides' packages — they don't conflict, they just both need to be in the file
- When the same package appears at two different versions, use the higher version unless a compatibility note exists (e.g. the `scipy==1.17.1` mac note in the current file)

---

## Verification Results (Run: August 2, 2026)

All checks passed ✓

| Check | Command | Result |
|---|---|---|
| Branch checkout | `git log --oneline -3` | HEAD at `167ddf8` |
| DB version | `alembic current` | `58a7244215f6 (head)` |
| Migration idempotency | `alembic upgrade 58a7244215f6` (×2) | No "Running upgrade" on second run |
| Phase 3 tests | `pytest tests/test_phase3.py -v` | **29 passed** |
| Phase 2 tests | `pytest backend/tests/ -v` | **215 passed, 14 skipped** |
| Full suite | `pytest tests/ backend/tests/ -q` | **244 passed, 14 skipped** |
| `deleted_at` columns | Supabase SQL Editor | **9 rows** across all 9 tables |
| No delete filtering | `grep -r "deleted_at" backend/` | PASS — zero matches outside Column declarations |
| Pool settings | `grep -E "pool_size\|max_overflow..."` | All 4 settings present on both engines |
| Idempotent migrations | Checked `1457aaa5273a`, `27cbe61817bc`, `0fb700c8f8dc` | All use `IF NOT EXISTS` guards |
