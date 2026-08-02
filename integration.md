# Plenary AI — Phase 3-5 Integration Verification Guide

**Branch:** `feature/phase3-5-backend-complete`
**Last verified:** 2026-08-02 · 270 passed · 14 skipped · 0 failed

---

## 1. Setup

```bash
git checkout feature/phase3-5-backend-complete
source venv/bin/activate
pip install -r requirements.txt

# Apply migration (adds all new columns + tables)
python -m alembic upgrade head
# Expected: Running upgrade 58a7244215f6, c5bbaac15bb5 -> e5f6a7b8c9d0

# Start stack (three separate terminals)
uvicorn backend.main:app --reload
celery -A backend.celery_app.celery_app worker --loglevel=info
redis-server
```

---

## 2. DB verification (Supabase / psql)

```bash
psql $DATABASE_URL
```

### 2.1 Stage 1 gap columns — must all return 1 row each

```sql
-- token_count added to meeting_chunks
SELECT column_name, data_type FROM information_schema.columns
  WHERE table_name = 'meeting_chunks' AND column_name = 'token_count';
-- Expected: token_count | integer

-- confidence added to key_decisions
SELECT column_name, data_type FROM information_schema.columns
  WHERE table_name = 'key_decisions' AND column_name = 'confidence';
-- Expected: confidence | double precision

-- citations added to meeting_questions
SELECT column_name, data_type FROM information_schema.columns
  WHERE table_name = 'meeting_questions' AND column_name = 'citations';
-- Expected: citations | text

-- is_admin added to users
SELECT column_name, data_type FROM information_schema.columns
  WHERE table_name = 'users' AND column_name = 'is_admin';
-- Expected: is_admin | boolean

-- agent_output_cache BS1 columns
SELECT column_name FROM information_schema.columns
  WHERE table_name = 'agent_output_cache'
    AND column_name IN ('cache_hit', 'cache_key', 'cache_expiry');
-- Expected: 3 rows returned
```

### 2.2 New Phase 5 tables — must all exist

```sql
\d processing_metrics
-- Expected columns: id, meeting_id, duration, transcription_time, diarization_time,
--                   ocr_time, embedding_time, llm_time, total_time, created_at

\d token_usage
-- Expected columns: id, meeting_id, agent, tokens, model, timestamp

\d ai_costs
-- Expected columns: id, meeting_id, user_id, model, tokens, cost, latency, timestamp

\d guardrail_events
-- Expected columns: id, meeting_id, user_id, prompt_injection_flag, grounding_score,
--                   blocked, reason, raw_input, timestamp

\d model_routing_log
-- Expected columns: id, meeting_id, selected_model, reason, latency, quality_score, timestamp

\d ai_config
-- Expected columns: id, key (UNIQUE), value, description, requires_restart,
--                   updated_at, updated_by
```

### 2.3 Migration head

```bash
python -m alembic current
# Expected: e5f6a7b8c9d0 (head) (mergepoint)
```

---

## 3. Swagger verification

Open `http://localhost:8000/docs` — confirm all groups appear:
**Admin**, **Analytics**, **Config**, **Search**, **SSE**, **Meetings**, **Processing**, **Chat**, **Authentication**

All routes exist under both `/` and `/api/v1/` prefix.

### 3.1 Auth

```bash
# Register
curl -s -X POST http://localhost:8000/register \
  -H "Content-Type: application/json" \
  -d '{"full_name":"Test User","email":"test@test.com","password":"pass1234"}'
# Expected: 201 {"id":1,"full_name":"Test User","email":"test@test.com",...}

# Login → save token
TOKEN=$(curl -s -X POST http://localhost:8000/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"pass1234"}' \
  | python -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

# Duplicate email → 400
curl -s -X POST http://localhost:8000/register \
  -H "Content-Type: application/json" \
  -d '{"full_name":"Test","email":"test@test.com","password":"pass1234"}'
# Expected: 400 {"detail":"Email already registered"}

# Bad credentials → 401
curl -s -X POST http://localhost:8000/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"wrong"}'
# Expected: 401 {"detail":"Invalid email or password"}
```

### 3.2 Meetings (Phase 3 — existing)

```bash
# Create meeting
curl -s -X POST http://localhost:8000/meetings \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Q3 Review","description":"Quarterly sync"}'
# Expected: 201 {"id":1,"title":"Q3 Review","status":"uploaded",...}

# List meetings
curl -s http://localhost:8000/meetings \
  -H "Authorization: Bearer $TOKEN"
# Expected: 200 [{"id":1,...}]

# All 7 read endpoints return 200+[] before processing
for ep in transcript ocr summary action-items key-decisions questions chunks; do
  curl -s http://localhost:8000/meetings/1/$ep \
    -H "Authorization: Bearer $TOKEN" | python -c "import sys,json; d=json.load(sys.stdin); print('$ep:', d.get('total',0), 'items')"
done
# Expected: each prints 0 items

# Other user's meeting → 403
curl -s http://localhost:8000/meetings/1 \
  -H "Authorization: Bearer $OTHER_TOKEN"
# Expected: 403 {"detail":"Not authorized to access this meeting"}
```

### 3.3 Processing & intelligence (Phase 4 — existing)

```bash
# Enqueue processing (file must be uploaded first)
curl -s -X POST http://localhost:8000/meetings/1/process \
  -H "Authorization: Bearer $TOKEN"
# Expected: 202 {"meeting_id":1,"task_id":"...","status":"queued","message":"..."}

# Poll status
curl -s http://localhost:8000/meetings/1/status \
  -H "Authorization: Bearer $TOKEN"
# Expected: 200 {"meeting_id":1,"status":"queued","progress":0,...}

# Intelligence before processing complete → 409
curl -s -X POST http://localhost:8000/meetings/1/intelligence \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"capabilities":["summarizer"]}'
# Expected: 409 {"detail":"Meeting processing is not complete yet..."}

# No auth → 401 on all processing endpoints
curl -s http://localhost:8000/meetings/1/status
# Expected: 401 {"detail":"Not authenticated"}
```

### 3.4 SSE processing stream (Phase 5 — new)

```bash
# Stream events for a meeting being processed
curl -N -H "Authorization: Bearer $TOKEN" \
  http://localhost:8000/meetings/1/process/stream
# Expected: text/event-stream with events like:
#   event: TRANSCRIBING
#   data: {"event":"TRANSCRIBING","progress":20,"meeting_id":1,"error":null,"timestamp":"..."}
#
#   event: COMPLETED
#   data: {"event":"COMPLETED","progress":100,...}
#
# Stream closes automatically after COMPLETED or FAILED.
# No auth → 401
```

### 3.5 Search & filter (Phase 5 — new)

```bash
# Full-text search
curl -s "http://localhost:8000/search?q=quarterly" \
  -H "Authorization: Bearer $TOKEN"
# Expected: 200 {"results":[{"id":1,"title":"Q3 Review",...}],"total":1,"query":"quarterly"}

# No match
curl -s "http://localhost:8000/search?q=zzznomatch" \
  -H "Authorization: Bearer $TOKEN"
# Expected: 200 {"results":[],"total":0,"query":"zzznomatch"}

# Filter by status
curl -s "http://localhost:8000/meetings/filter?status=completed" \
  -H "Authorization: Bearer $TOKEN"
# Expected: 200 {"results":[...],"total":N,"filters":{"status":"completed"}}

# Filter no params → returns all user's meetings
curl -s "http://localhost:8000/meetings/filter" \
  -H "Authorization: Bearer $TOKEN"
# Expected: 200 {"results":[...],"total":N,"filters":{}}

# No auth → 401
curl -s "http://localhost:8000/search?q=test"
# Expected: 401 {"detail":"Not authenticated"}

# /api/v1 prefix works identically
curl -s "http://localhost:8000/api/v1/search?q=quarterly" \
  -H "Authorization: Bearer $TOKEN"
# Expected: same response as unprefixed
```

### 3.6 Admin endpoints (Phase 5 — new, requires is_admin=True)

```bash
# Set a user as admin in DB first:
# UPDATE users SET is_admin = true WHERE email = 'test@test.com';
# Then re-login to get a new token with the updated user state.

ADMIN_TOKEN=$(curl -s -X POST http://localhost:8000/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"pass1234"}' \
  | python -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

# Processing dashboard
curl -s http://localhost:8000/admin/processing \
  -H "Authorization: Bearer $ADMIN_TOKEN" | python -m json.tool
# Expected: {"queued_count":0,"processing_count":0,"failed_count":0,
#             "retry_count":0,"total_processed":0}

# Cache stats
curl -s http://localhost:8000/admin/cache \
  -H "Authorization: Bearer $ADMIN_TOKEN" | python -m json.tool
# Expected: {"total_entries":0,"unique_meetings":0,"unique_capabilities":0,
#             "cache_hit_count":0,"cache_miss_count":0,"hit_rate":0.0}

# Worker status (empty when Celery not connected — never 500)
curl -s http://localhost:8000/admin/workers \
  -H "Authorization: Bearer $ADMIN_TOKEN" | python -m json.tool
# Expected: {"workers":[],"total_workers":0,"queue_length":0}

# Platform stats
curl -s http://localhost:8000/admin/stats \
  -H "Authorization: Bearer $ADMIN_TOKEN" | python -m json.tool
# Expected: {"total_users":1,"total_meetings":1,"total_processed":0,
#             "total_failed":0,"total_tokens_used":0,"total_cost_usd":0.0,
#             "avg_processing_time_seconds":0.0}

# Configured models (read-only)
curl -s http://localhost:8000/admin/models \
  -H "Authorization: Bearer $ADMIN_TOKEN" | python -m json.tool
# Expected: {"models":[{"model_name":"...", "model_type":"whisper","configured":true,...},
#                       {"model_type":"llm",...}, ...]}

# Non-admin blocked → 403
curl -s http://localhost:8000/admin/stats \
  -H "Authorization: Bearer $TOKEN"
# Expected: 403 {"detail":"Admin privileges required"}

# No auth → 401
curl -s http://localhost:8000/admin/stats
# Expected: 401 {"detail":"Not authenticated"}
```

### 3.7 Analytics endpoints (Phase 5 — new)

```bash
# All return valid empty shapes before data is written by AI-side systems.

curl -s http://localhost:8000/analytics/tokens | python -m json.tool
# Expected: {"total_tokens":0,"by_model":{},"by_agent":{},"latest_entry":null}
# NOTE: stays zero until teammate's Token Manager writes to token_usage table

curl -s http://localhost:8000/analytics/costs | python -m json.tool
# Expected: {"total_cost_usd":0.0,"by_model":{},"by_user":{},"latest_entry":null}
# NOTE: stays zero until teammate's Cost Tracker writes to ai_costs table

curl -s http://localhost:8000/analytics/cache | python -m json.tool
# Expected: {"total_entries":0,"hit_count":0,"miss_count":0,"hit_rate":0.0,"by_capability":{}}

curl -s http://localhost:8000/analytics/models | python -m json.tool
# Expected: []
# NOTE: stays empty until teammate's Model Router writes to model_routing_log table
```

### 3.8 Config endpoints (Phase 5 — new)

```bash
# Read all (empty until keys are PUT'd)
curl -s http://localhost:8000/config | python -m json.tool
# Expected: {"config":{}}

# Read a specific live key (reads live from settings, no DB row needed)
curl -s http://localhost:8000/config/top_k | python -m json.tool
# Expected: {"key":"top_k","value":"5","description":"...","requires_restart":false}

curl -s http://localhost:8000/config/temperature | python -m json.tool
# Expected: {"key":"temperature","value":"0.7","requires_restart":false}

# Update a live-reloadable key (takes effect immediately)
curl -s -X PUT http://localhost:8000/config/top_k \
  -H "Content-Type: application/json" \
  -d '{"value":"15"}' | python -m json.tool
# Expected: {"key":"top_k","value":"15","requires_restart":false}

# Update a restart-required key (stored but flagged)
curl -s -X PUT http://localhost:8000/config/context_size \
  -H "Content-Type: application/json" \
  -d '{"value":"8192"}' | python -m json.tool
# Expected: {"key":"context_size","value":"8192","requires_restart":true}
# NOTE: server must be restarted for context_size to take effect

# Invalid value → 400
curl -s -X PUT http://localhost:8000/config/top_k \
  -H "Content-Type: application/json" \
  -d '{"value":"999"}'
# Expected: 400 {"detail":"Invalid value for 'top_k': ..."}

# Unknown key → 404
curl -s http://localhost:8000/config/nonexistent
# Expected: 404 {"detail":"Configuration key 'nonexistent' not found"}
```

---

## 4. Test commands

```bash
# Full suite
python -m pytest backend/tests/ -q
# Expected: 270 passed, 14 skipped, 0 failed

# With strict DeprecationWarning promotion (CI gate)
python -m pytest backend/tests/ -W error::DeprecationWarning -q
# Expected: 270 passed, 14 skipped, 0 failed, 0 collection errors
# One cosmetic StarletteDeprecationWarning line may print — not a failure, exit 0.

# With coverage
python -m pytest backend/tests/ --cov=backend --cov-report=term-missing -q
# Expected: 270 passed, 14 skipped, 0 failed · TOTAL ~68% coverage
# (AI pipeline stages excluded — require real GPU models)

# Phase 5 only
python -m pytest backend/tests/test_phase5_platform.py -v
# Expected: 57 tests, all PASSED
# 2 SSE tests marked xfail — asyncpg teardown in test env, not a code bug

# Phase 2 regression check
python -m pytest backend/tests/test_phase2_integration.py -v
# Expected: 35 tests, all PASSED

# Agents only
python -m pytest backend/tests/agents/ -q
# Expected: 183 tests, all PASSED
```

---

## 5. Known incomplete — not backend bugs

These endpoints and tables will return empty/zero data until AI-side integration finishes:

| Item | Waiting on | Expected response now |
|---|---|---|
| `/analytics/tokens` · `token_usage` table | Teammate's Token Manager (currently skeletal) | `total_tokens: 0` |
| `/analytics/costs` · `ai_costs` table | Teammate's Cost Tracker (currently skeletal) | `total_cost_usd: 0.0` |
| `/analytics/models` · `model_routing_log` table | Teammate's Model Router (not implemented) | `[]` |
| `guardrail_events` table | Guardrails injected but no event emission wired | empty table |
| `processing_metrics` table | No write path built yet — computed from `processing_logs` | empty table |

---

## 6. Open human decisions

- **`summaries` schema** — single `summary` column vs separate `executive_summary` + `meeting_summary`?
- **`/intelligence` vs separate endpoints** — keep single entry point or add `/summarize`, `/actions`, etc.?
- **Delete `routes/intelligence.py`** — dead duplicate, not registered in `main.py`
- **Rate-limit values** — `5/min` on intelligence may be too tight; set per actual usage tolerance
- **`/api/v1` hard cutover** — when to remove unprefixed aliases; coordinate with frontend first
