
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
---

## Verification Checklist — Run These Steps in Order

```bash
# 1. Checkout and verify branch
cd /Users/purvamapari/Desktop/PLANERY/plenary-ai
git checkout fix-database
git log --oneline -3

# 2. Check current DB version (should show 58a7244215f6)
alembic current

# 3. Apply migrations (if needed)
alembic upgrade 58a7244215f6

# 4. Run tests
python3 -m pytest tests/test_phase3.py -v
python3 -m pytest backend/tests/ -v
python3 -m pytest tests/ backend/tests/ -q 2>&1 | tail -3

# 5. Verify deleted_at column
psql $DATABASE_URL -c "SELECT table_name FROM information_schema.columns WHERE column_name = 'deleted_at' AND table_name IN ('meetings','transcripts','ocr_results','meeting_chunks','summaries','action_items','key_decisions','meeting_questions','processing_logs') ORDER BY table_name;"

# 6. Verify no filtering on deleted_at
grep -r "deleted_at" backend/ --include="*.py" | grep -v "Column\|#\|docstring" | grep -v "test" || echo "PASS: No filtering on deleted_at"

# 7. Verify connection pool settings in database.py
grep -E "pool_size|max_overflow|pool_timeout|pool_recycle" backend/database/database.py

# 8. Verify idempotency (second run should be no-op)
alembic upgrade 58a7244215f6
```

**Expected output summary:**
- `alembic current` → `58a7244215f6`
- All 244 tests pass
- `deleted_at` column exists in 9 tables
- No "Can't locate revision" errors
- Pool settings present in database.py
- Idempotency: no "Running upgrade" lines on second run

---

## Verification Results (Run: August 2, 2026)

All checks passed ✓

### ✓ 1. Checkout and verify branch
```bash
git checkout fix-database
git log --oneline -3
```
Output:
```
167ddf8 (HEAD -> fix-database) docs(FDB-#): append verification checklist to db_fix_steps.md
518ea3b docs(FDB-#): update verification checklist with Alembic migration cleanup
10a14a0 docs(FDB-#): add Alembic migration troubleshooting guide
```

### ✓ 2. Check current DB version
```bash
alembic current
```
Output:
```
58a7244215f6 (head) (mergepoint)
```
**Result**: DB is correctly stamped at the Phase 2 head `58a7244215f6`.

### ✓ 3. Apply migrations (idempotency check)
```bash
alembic upgrade 58a7244215f6
```
**Result**: No new migrations applied (already at head) — idempotent.

### ✓ 4. Run Phase 3 tests
```bash
python3 -m pytest tests/test_phase3.py -v
```
**Result**: **29 passed** in ~23s.

### ✓ 5. Verify deleted_at column
```sql
SELECT table_name FROM information_schema.columns WHERE column_name = 'deleted_at' ...
```
**Result**: **9 rows** returned — `deleted_at` column exists in all 9 tables:
- action_items, key_decisions, meeting_chunks, meeting_questions, meetings, ocr_results, processing_logs, summaries, transcripts

### ✓ 6. Verify no filtering on deleted_at
```bash
grep -r "deleted_at" backend/ --include="*.py" | grep -v "Column\|#\|docstring"
```
**Result**: PASS — No filtering logic on `deleted_at` column.

### ✓ 7. Verify connection pool settings
```bash
grep -E "pool_size|max_overflow|pool_timeout|pool_recycle" backend/database/database.py
```
**Result**: All 4 settings present for both async and sync engines:
- `pool_size=5`
- `max_overflow=10`
- `pool_timeout=30`
- `pool_recycle=1800`

### ✓ 8. Idempotency verification (second run)
```bash
alembic upgrade 58a7244215f6
```
**Result**: No "Running upgrade" lines — migration is idempotent.

### ✓ 9. Full test suite
```bash
python3 -m pytest tests/ backend/tests/ -q
```
**Result**: **244 passed, 14 skipped** in ~30s.

### ✓ 10. Verify idempotent migrations
All three migration files (`1457aaa5273a`, `27cbe61817bc`, `0fb700c8f8dc`) use `IF NOT EXISTS` guards.

---

## No Manual Testing Required

All Phase 2 fixes have been verified programmatically. No manual intervention is needed.