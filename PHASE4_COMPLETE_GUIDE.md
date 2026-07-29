# Phase 4: Complete Testing & Verification Guide

## 4. Manual Testing Commands (All 65 Tests ✅ PASS)

### Quick Test (10 seconds)
```bash
pytest backend/tests/agents/ -q
# Output: 65 passed in 10.93s
```

### Full Test Suite with Details (1 minute)
```bash
pytest backend/tests/agents/ -v
```

### Test Individual Components

**Test all agents (Summarizer, ActionItem, Decision, Risk, QA, FollowUp, Supervisor):**
```bash
pytest backend/tests/agents/test_agents.py -v
# 17 tests passed
```

**Test base utilities (transcript context, parse-with-retry):**
```bash
pytest backend/tests/agents/test_base.py -v
# 11 tests passed
```

**Test LangGraph orchestration:**
```bash
pytest backend/tests/agents/test_graph.py -v
# 3 tests passed
```

**Test 3-tier memory system:**
```bash
pytest backend/tests/agents/test_memory.py -v
# 15 tests passed
```

**Test Pydantic schemas (versioned 1.0):**
```bash
pytest backend/tests/agents/test_schemas.py -v
# 19 tests passed
```

**Test state management:**
```bash
pytest backend/tests/agents/test_state.py -v
# 3 tests passed
```

### Test with Coverage Report
```bash
pytest backend/tests/agents/ --cov=backend.services.agents --cov-report=html
# Opens: htmlcov/index.html in browser
```

### Run Single Test
```bash
pytest backend/tests/agents/test_agents.py::TestSummarizerNode::test_produces_output -v
```

### Test Summary
```
✅ test_agents.py ...................... 17/17 PASS (Agent nodes)
✅ test_base.py ........................ 11/11 PASS (Utilities)
✅ test_graph.py ....................... 3/3 PASS (Orchestration)
✅ test_memory.py ...................... 15/15 PASS (Memory layer)
✅ test_schemas.py ..................... 19/19 PASS (Pydantic schemas)
✅ test_state.py ....................... 3/3 PASS (State management)

TOTAL: 65/65 PASS ✅
Runtime: ~11 seconds
```

---

## 5. Manual Swagger Testing Steps

### Step 1: Start Server
```bash
cd c:\Users\Acer\plenary-ai-clean
.\venv\Scripts\Activate.ps1
uvicorn backend.main:app --reload
```
Server runs at: `http://127.0.0.1:8000`

### Step 2: Open Swagger UI
URL: `http://127.0.0.1:8000/docs`

### Step 3: Authentication
1. Find `POST /login` endpoint
2. Click "Try it out"
3. Enter credentials:
   ```json
   {
     "email": "testuser@example.com",
     "password": "password123"
   }
   ```
4. Click "Execute"
5. Copy the `access_token` from response

### Step 4: Authorize Swagger
1. Click blue "Authorize" button (top right)
2. Paste: `Bearer <your_access_token>`
3. Click "Authorize"
4. Close the dialog

### Step 5: Create Meeting
1. Find `POST /meetings` endpoint
2. Click "Try it out"
3. Enter body:
   ```json
   {
     "title": "Phase 4 Test Meeting"
   }
   ```
4. Click "Execute"
5. Copy `meeting_id` from response

### Step 6: Upload Video File
1. Find `POST /meetings/{meeting_id}/upload` endpoint
2. Click "Try it out"
3. Replace `{meeting_id}` with your meeting ID
4. Select a video file (must have audio, not silent)
5. Click "Execute"
6. Check response: `"status": "uploaded"`

### Step 7: Trigger Processing
1. Find `POST /meetings/{meeting_id}/reprocess` endpoint
2. Click "Try it out"
3. Replace `{meeting_id}`
4. Click "Execute"
5. Wait 2-5 minutes (in terminal, watch for progress logs)

### Step 8: Check Processing Status
1. Find `GET /meetings/{meeting_id}/result` endpoint
2. Click "Try it out"
3. Replace `{meeting_id}`
4. Click "Execute"
5. Verify response contains:
   - `"status": "embedding_complete"`
   - `"transcript": "..."` (actual text, not empty)
   - `"progress": 100`

### Step 9: Trigger Phase 4 Intelligence 🎯 (Main Test)
1. Find `POST /meetings/{meeting_id}/intelligence` endpoint
2. Click "Try it out"
3. Replace `{meeting_id}`
4. Request body:
   ```json
   {
     "capabilities": [
       "SUMMARIZER",
       "ACTION_ITEM",
       "DECISION",
       "RISK"
     ]
   }
   ```
5. Click "Execute"
6. Wait 30-60 seconds
7. Check response for these sections:
   ```json
   {
     "meeting_id": 7,
     "user_id": 5,
     "result": {
       "summary": {
         "summary": "...",
         "key_points": [...],
         "objectives": [...],
         "schema_version": "1.0"
       },
       "action_items": {
         "items": [...],
         "total_count": N,
         "schema_version": "1.0"
       },
       "decisions": {
         "decisions": [...],
         "schema_version": "1.0"
       },
       "risks": {
         "risks": [...],
         "schema_version": "1.0"
       },
       "processing_metadata": {
         "timestamp": "...",
         "execution_time_ms": 45000,
         "cache_hit": false,
         "agents_executed": 4
       }
     }
   }
   ```

### Step 10: Verify Output
✅ All 4 agents executed:
  - `summary` has text
  - `action_items` has items list
  - `decisions` has decisions list
  - `risks` has risks list

✅ Schema version is "1.0" on all objects

✅ Execution time is reasonable (30-120 seconds)

---

## 6. Database, Alembic, .env Verification

### 6.1 Check Alembic Migration Status
```bash
cd c:\Users\Acer\plenary-ai-clean

# Show current migration head
alembic current
# Output: 94519013559a (head) ✓

# Show full migration history
alembic history --verbose

# Expected output includes:
# f1e2d3c4b5a6 Initial schema
# ec642e861af1 Phase 3 chunks/embeddings
# ... other migrations ...
# 94519013559a Add Phase 4 schema fixes (current head)
```

### 6.2 Verify Database Columns (PostgreSQL)

**Check meetings table:**
```sql
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'meetings'
ORDER BY ordinal_position;
```

Expected NEW columns (Phase 4):
- ✅ `language` VARCHAR
- ✅ `duration` INTEGER
- ✅ `raw_transcript` TEXT
- ✅ `transcript` TEXT
- ✅ `speaker_transcript` TEXT
- ✅ `intelligence` JSONB (optional, written by Phase 4)

**Check ocr_results table:**
```sql
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'ocr_results'
ORDER BY ordinal_position;
```

Expected NEW columns (Phase 4):
- ✅ `engine_used` VARCHAR(50)
- ✅ `total_frames_sampled` INTEGER
- ✅ `frames_with_text` INTEGER

### 6.3 Verify .env Configuration

```bash
# Check if all Phase 4 variables are set
grep -E "AGENT_|GROQ_|HF_TOKEN" .env

# Expected output:
# AGENT_LLM_MODEL=llama-3.3-70b-versatile
# AGENT_SUPERVISOR_MODEL=llama-3.3-70b-versatile
# AGENT_MAX_RETRIES=2
# AGENT_MAX_CONV_TURNS=20
# AGENT_USE_CACHE=true
# GROQ_API_KEY=gsk_...
# HF_TOKEN=hf_...
```

### 6.4 Verify ORM Models Have New Columns

```bash
python -c "
from backend.models.meeting import Meeting
from backend.models.ocr_result import OCRResult

print('✓ Meeting table columns:')
for col in Meeting.__table__.columns:
    if col.name in ['language', 'duration', 'raw_transcript', 'transcript', 'speaker_transcript', 'intelligence']:
        print(f'  {col.name}: {col.type}')

print('\n✓ OCRResult table columns:')
for col in OCRResult.__table__.columns:
    if col.name in ['engine_used', 'total_frames_sampled', 'frames_with_text']:
        print(f'  {col.name}: {col.type}')
"
```

Expected output:
```
✓ Meeting table columns:
  language: VARCHAR
  duration: INTEGER
  raw_transcript: TEXT
  transcript: TEXT
  speaker_transcript: TEXT
  intelligence: JSON

✓ OCRResult table columns:
  engine_used: VARCHAR(50)
  total_frames_sampled: INTEGER
  frames_with_text: INTEGER
```

### 6.5 Verify Config Settings Load

```bash
python -c "
from backend.config import settings

# Check Phase 4 agent settings
print('Phase 4 Agent Settings:')
print(f'  AGENT_LLM_MODEL: {settings.AGENT_LLM_MODEL}')
print(f'  AGENT_MAX_RETRIES: {settings.AGENT_MAX_RETRIES}')
print(f'  AGENT_MAX_CONV_TURNS: {settings.AGENT_MAX_CONV_TURNS}')
print(f'  AGENT_USE_CACHE: {settings.AGENT_USE_CACHE}')

# Check credentials
print(f'\nCredentials Set:')
print(f'  GROQ_API_KEY: {bool(settings.GROQ_API_KEY)}')
print(f'  HF_TOKEN: {bool(settings.HF_TOKEN)}')

# Check audio settings
print(f'\nAudio Settings:')
print(f'  WHISPER_MODEL: {settings.WHISPER_MODEL}')
print(f'  DIARIZATION_MODEL: {settings.DIARIZATION_MODEL}')
print(f'  AUDIO_SAMPLE_RATE: {settings.AUDIO_SAMPLE_RATE}')
"
```

### 6.6 Quick Smoke Test

```bash
python -c "
# Test all Phase 4 imports
from backend.services.agents.orchestrator import run_meeting_intelligence
from backend.services.agents.summarizer import summarizer_node
from backend.services.agents.action_item import action_item_node
from backend.services.agents.decision import decision_node
from backend.services.agents.risk import risk_node
from backend.services.agents.qa import qa_node
from backend.services.agents.follow_up import follow_up_node
from backend.services.agents.supervisor import supervisor_node
from backend.services.agents.memory import ConversationMemory, Tier3CrossMeetingMemory
from backend.services.agents.langgraph_workflow import build_graph

print('✅ All Phase 4 imports successful')
print('✅ All agents available')
print('✅ Memory system available')
print('✅ LangGraph workflow available')
"
```

---

## Verification Checklist

```
Database & Migrations:
  [ ] alembic current shows: 94519013559a (head)
  [ ] meetings table has: language, duration, raw_transcript, transcript, speaker_transcript
  [ ] ocr_results table has: engine_used, total_frames_sampled, frames_with_text
  [ ] No migration errors in DB

Configuration:
  [ ] .env has AGENT_LLM_MODEL
  [ ] .env has AGENT_MAX_RETRIES
  [ ] .env has GROQ_API_KEY (not empty)
  [ ] .env has HF_TOKEN (not empty)
  [ ] config.py loads all settings without errors

Code:
  [ ] ORM models load with new columns
  [ ] Phase 4 imports work (agents, memory, orchestrator)
  [ ] All 65 tests pass
  [ ] No warnings during test run

Manual Testing:
  [ ] Server starts without errors
  [ ] Swagger UI accessible
  [ ] Login works
  [ ] Meeting created
  [ ] Video uploaded
  [ ] Processing completes (status: embedding_complete)
  [ ] Transcript populated (not empty)
  [ ] Intelligence endpoint returns all 4 capabilities
  [ ] Output has schema_version: "1.0"

Final Status:
  [ ] ✅ Phase 4 Complete and Verified
```

---

## Quick Verification Summary (3 minutes)

```bash
# 1. Test imports (10 seconds)
python -c "from backend.services.agents.orchestrator import run_meeting_intelligence; print('✓')"

# 2. Check migration (5 seconds)
alembic current

# 3. Check config (5 seconds)
python -c "from backend.config import settings; print(f'GROQ_API_KEY: {bool(settings.GROQ_API_KEY)}')"

# 4. Run tests (11 seconds)
pytest backend/tests/agents/ -q

# Total: ~40 seconds to verify everything works
```

---

## If Something Fails

**Tests fail:**
```bash
pytest backend/tests/agents/test_agents.py -vv --tb=short
# Check error messages, usually missing credentials or imports
```

**Migration fails:**
```bash
alembic current  # Check current status
alembic upgrade head  # Try upgrading
# If columns exist: run ADD COLUMN IF NOT EXISTS manually
```

**Config settings missing:**
```bash
# Ensure .env has all variables
grep AGENT_ .env
grep GROQ_API_KEY .env
grep HF_TOKEN .env
```

**Server won't start:**
```bash
python -c "from backend.main import app; print('✓ App loads')"
# Check for import errors above
```

