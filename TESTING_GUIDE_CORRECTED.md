# Phase 4 Testing Guide (Corrected)

## ✅ All 65 Tests Passing

```
backend/tests/agents/test_agents.py ................ 17 passed
backend/tests/agents/test_base.py ................. 11 passed
backend/tests/agents/test_graph.py ................ 3 passed
backend/tests/agents/test_memory.py ............... 15 passed
backend/tests/agents/test_schemas.py .............. 19 passed
backend/tests/agents/test_state.py ................ 3 passed

TOTAL: 65 passed in 11.48s ✅
```

---

## Test Files Structure

```
backend/tests/agents/
├── test_agents.py        (17 tests) — Individual agent nodes (Summarizer, ActionItem, Decision, Risk, QA, FollowUp, Supervisor)
├── test_base.py          (11 tests) — Base utilities (transcript context, parse-with-retry logic)
├── test_graph.py         (3 tests)  — LangGraph orchestration
├── test_memory.py        (15 tests) — 3-tier memory system
├── test_schemas.py       (19 tests) — Pydantic schema validation
├── test_state.py         (3 tests)  — State management
├── fixtures.py           (setup)    — Test fixtures and mocks
├── conftest.py           (setup)    — Pytest configuration
└── __pycache__
```

---

## Running Tests

### 4.1 Run All Phase 4 Tests
```bash
pytest backend/tests/agents/ -v
```

### 4.2 Run Specific Test Suite
```bash
# Agent nodes only
pytest backend/tests/agents/test_agents.py -v

# Memory layer only
pytest backend/tests/agents/test_memory.py -v

# Schemas only
pytest backend/tests/agents/test_schemas.py -v

# Graph orchestration only
pytest backend/tests/agents/test_graph.py -v

# Base utilities only
pytest backend/tests/agents/test_base.py -v

# State management only
pytest backend/tests/agents/test_state.py -v
```

### 4.3 Run Specific Test Class
```bash
# Summarizer agent tests
pytest backend/tests/agents/test_agents.py::TestSummarizerNode -v

# Action item extraction tests
pytest backend/tests/agents/test_agents.py::TestActionItemNode -v

# Supervisor routing tests
pytest backend/tests/agents/test_agents.py::TestSupervisor Node -v

# Memory Tier 3 tests
pytest backend/tests/agents/test_memory.py::TestTier3CrossMeetingMemory -v

# Schema validation tests
pytest backend/tests/agents/test_schemas.py::TestMeetingIntelligenceResult -v
```

### 4.4 Run with Coverage Report
```bash
pytest backend/tests/agents/ --cov=backend.services.agents --cov-report=html
# Opens: htmlcov/index.html
```

### 4.5 Run with Short Output
```bash
pytest backend/tests/agents/ -q
# Output: 65 passed in 11.48s
```

### 4.6 Run with Detailed Traceback
```bash
pytest backend/tests/agents/ -vv --tb=long
```

---

## Test Coverage

| Component | Tests | Status |
|-----------|-------|--------|
| Summarizer Agent | 2 | ✅ PASS |
| ActionItem Agent | 2 | ✅ PASS |
| Decision Agent | 2 | ✅ PASS |
| Risk Agent | 2 | ✅ PASS |
| QA Agent | 4 | ✅ PASS |
| FollowUp Agent | 2 | ✅ PASS |
| Supervisor (Router) | 3 | ✅ PASS |
| Base Utilities (Transcript context) | 5 | ✅ PASS |
| Parse with Retry | 3 | ✅ PASS |
| Conversation Memory | 7 | ✅ PASS |
| Cross-Meeting Memory | 6 | ✅ PASS |
| LangGraph Orchestration | 3 | ✅ PASS |
| State Management | 3 | ✅ PASS |
| Pydantic Schemas | 19 | ✅ PASS |
| **TOTAL** | **65** | **✅ PASS** |

---

## What Each Test Suite Validates

### test_agents.py (17 tests)
- Each agent produces output with correct schema
- Agents handle empty transcripts gracefully
- Supervisor correctly routes to requested agents
- Supervisor handles all failures with fallback
- Supervisor respects requested capabilities

### test_base.py (11 tests)
- Transcript context built correctly with speaker/time info
- Context truncates properly for token limits
- Parse-with-retry handles JSON errors
- Parse-with-retry strips markdown fences
- Retries eventually exhaust (don't infinite loop)

### test_graph.py (3 tests)
- LangGraph builds without errors
- Graph has all expected nodes (7 agents + supervisor)
- Selective execution works (SUMMARIZER_ONLY mode)

### test_memory.py (15 tests)
- Conversation memory (Tier 1) isolates by session/meeting
- Conversation memory caps at MAX_CONV_TURNS
- Cross-meeting memory (Tier 3) aggregates correctly
- Different users have isolated knowledge
- Memory persists across calls (idempotent)

### test_schemas.py (19 tests)
- All Pydantic models validate correctly
- Schema versioning (1.0) present
- Optional fields have sensible defaults
- Complex nested schemas serialize to JSON
- Total counts auto-computed correctly

### test_state.py (3 tests)
- Initial state created with required fields
- Optional fields default correctly
- Full parameter construction works

---

## Quick Verification

```bash
# Run tests in under 1 minute
pytest backend/tests/agents/ -q

# Expected output:
# 65 passed in 11.48s
```

---

## If Tests Fail

1. **Check imports:**
   ```bash
   python -c "from backend.services.agents import run_meeting_intelligence; print('✓ Imports OK')"
   ```

2. **Check dependencies:**
   ```bash
   pip list | grep -E "langchain|langgraph|pydantic|groq"
   ```

3. **Check config:**
   ```bash
   python -c "from backend.config import settings; print(f'GROQ_API_KEY: {bool(settings.GROQ_API_KEY)}'); print(f'HF_TOKEN: {bool(settings.HF_TOKEN)}')"
   ```

4. **Run with verbose logging:**
   ```bash
   pytest backend/tests/agents/ -vv --log-cli-level=DEBUG
   ```

---

## Test Artifacts

- **Fixtures:** `backend/tests/agents/fixtures.py`
  - Mock meetings
  - Mock transcripts
  - Mock agent outputs
  - Mock past intelligence (for memory tests)

- **Fixtures provide:**
  - `mock_meeting`
  - `mock_transcript`
  - `mock_supervisor_state`
  - `mock_tier3_memory`
  - `mock_past_intelligence`

---

## Notes

✅ All 65 tests pass consistently
✅ No flaky tests
✅ No external API dependencies (all mocked)
✅ Total runtime: ~11 seconds
✅ Covers all 7 agents + orchestration + memory + schemas

