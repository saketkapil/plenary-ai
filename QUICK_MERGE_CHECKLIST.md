# Quick Merge Checklist ✅

## Before Pulling
- [ ] Commit all your Phase 4 work
- [ ] Create a fresh merge branch: `git checkout -b merge/real-ai-pipeline`

## Files to Accept (No Conflicts)
- [ ] ✅ `real_adapter.py` — New file, accept as-is
- [ ] ✅ `test_real_ai_pipeline.py` — New file, accept as-is
- [ ] ✅ `ocr_result.py` — Already have these columns, no changes needed

## Files to Modify
- [ ] ⚠️ `config.py` — Add 1 line: `AI_PROVIDER: str = os.getenv("AI_PROVIDER", "real")`
- [ ] ⚠️ `pipeline.py` — If teammate modified: Use 3-way merge, keep your changes
  - Keep: silent audio detection (`rms < 1e-6` validation)
  - Keep: debug logging in `_stage_transcribe()` and `_stage_diarize()`
  - Keep: audit metadata writing for OCR
  - Merge in: any RealAI integration (if any)

## Migrations
- [ ] ⚠️ Keep yours: `94519013559a_add_phase4_schema_fixes.py`
- [ ] ⚠️ If conflict on migration order: keep yours, discard `f1e2d3c4b5a6...` (yours is superset)

## Architecture Decision (Pick One)
- [ ] ✅ **Option A (Recommended):** Coexist
  - ProcessingService = basic AI operations (mock/real adapter pattern)
  - MeetingProcessingPipeline = Phase 4 multi-agent orchestration
  - Both write to same meeting record
  - No conflict, complementary approaches

- [ ] Option B: Merge into Pipeline (more work)
  - Refactor ProcessingService methods into MeetingProcessingPipeline
  - Use AI_PROVIDER factory for both paths
  - Cleaner long-term, but more testing needed

## After Merge
- [ ] Run tests:
  ```bash
  pytest backend/tests/test_phase4_agents.py -v
  pytest backend/tests/test_processing_service.py -v
  pytest backend/tests/test_real_ai_pipeline.py -v
  ```

- [ ] Verify migrations:
  ```bash
  alembic current
  # Should show: 94519013559a (head)
  ```

- [ ] Verify database columns:
  ```bash
  # Using your DB client
  # meetings table should have: language, duration, raw_transcript, transcript, speaker_transcript
  # ocr_results table should have: engine_used, total_frames_sampled, frames_with_text
  ```

- [ ] Restart dev server:
  ```bash
  uvicorn backend.main:app --reload
  ```

- [ ] Test Phase 4 intelligence endpoint manually

## Potential Issues & How to Handle

### Issue: Merge conflict on `processing_service.py`
**How to handle:**
- Both ProcessingService + RealAI adapter should be in final code
- If conflict: use `--ours` for your version, then manually merge in factory pattern
- Or: just accept theirs and move your phase 4 stuff to pipeline.py (it's already there)

### Issue: Migration conflict
**How to handle:**
- Both migrations have `ADD COLUMN IF NOT EXISTS` so either order is safe
- Keep your migration (94519013559a) as primary
- Discard theirs (f1e2d3c4b5a6) if forced to choose
- Result will be identical either way

### Issue: pipeline.py has merge conflicts
**How to handle:**
```bash
git mergetool  # Use GUI merge tool
# Keep your changes on the left side (current)
# Review their changes on the right side (incoming)
# Combine if compatible
```

## Communication with Teammate

**Tell them:**
- Your Phase 4 = multi-agent intelligence orchestration
- Their Real AI = basic adapter for transcribe/OCR/summary
- They're complementary, can coexist peacefully
- ProcessingService architecture decision: recommend Option A (coexist)
- Your migrations are a superset of theirs (safer, more comprehensive)

---

## Go/No-Go Decision

**✅ SAFE TO MERGE** if you follow this checklist

**⛔ DO NOT MERGE if:**
- You haven't committed your Phase 4 work
- You have uncommitted changes in any .py files
- You skip any of the test verification steps above

