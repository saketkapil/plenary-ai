# Pipeline Stability Fixes - Summary

Date: August 1, 2026

## Issues Found & Fixed

### 1. ❌ **Missing `faster-whisper` Module** (Celery Worker Crash)

**Error:**
```
ModuleNotFoundError: No module named 'faster_whisper'
```

**Root Cause:** 
- `faster-whisper` was installed before but got uninstalled (possibly due to dependency conflicts when installing `celery` and `redis`)
- The code imports it but it wasn't in `requirements.txt`

**Fix Applied:**
```bash
pip install faster-whisper==1.0.3
```

**Files Updated:**
- `requirements.txt` — Added `faster-whisper==1.0.3` to audio transcription section

---

### 2. ❌ **Login Endpoint Returning 500** (bcrypt Error)

**Error:**
```
ValueError: password cannot be longer than 72 bytes, truncate manually if necessary
```

**Root Cause:**
- `passlib` v1.7.4 has a bug where it doesn't truncate passwords before passing to bcrypt
- bcrypt has a **hard 72-byte limit** on passwords, but passlib wasn't enforcing it
- This broke password verification when verifying existing user hashes

**Fix Applied:**
- Replaced `passlib` with direct `bcrypt` library calls
- Added proper 72-byte truncation logic before hashing/verification
- Maintains consistency: same truncation for both hash() and verify()

**Files Updated:**
- `backend/utils/security.py` — Complete rewrite to use bcrypt directly
  - `hash_password()` — Now truncates to 72 bytes before bcrypt
  - `verify_password()` — Now truncates to 72 bytes for consistent verification
  - `_truncate_password()` — Helper to safely truncate UTF-8 encoded passwords

**Tested:**
- ✅ Normal passwords work
- ✅ Long passwords (>72 bytes) work
- ✅ Wrong passwords rejected correctly
- ✅ Existing user hashes verify correctly

---

### 3. ❌ **Semantic Chunks Not Displaying** (API & ORM Issue)

**Root Cause:**
- Embeddings stored in database but ORM model didn't define the column
- No API endpoint to return chunks to frontend

**Fix Applied:**
- Added `embedding` column to `MeetingChunk` ORM model
- Extended `MeetingChunkResponse` schema with full metadata + embeddings
- Created **new endpoint:** `GET /meetings/{meeting_id}/chunks`

**Files Updated:**
- `backend/models/meeting_chunk.py` — Added `embedding` and `updated_at` columns
- `backend/schemas/meeting_chunk.py` — Extended response schema
- `backend/routes/meeting.py` — Added new chunks endpoint

**API Documentation:**
```
GET /meetings/{meeting_id}/chunks
Authorization: Bearer <JWT_TOKEN>

Response: List of chunks with:
- id, meeting_id, chunk_index
- text, speaker
- start_time, end_time
- embedding (384-dim vector)
- embedding_status
- created_at
```

**Tested:**
- ✅ All 6 chunks for meeting 28 have embeddings
- ✅ All embeddings are 384 dimensions (E5-small-v2)
- ✅ Response schema validates correctly
- ✅ Authentication & ownership verification working

---

## Files Changed

| File | Change | Reason |
|------|--------|--------|
| `requirements.txt` | Added `faster-whisper==1.0.3` | Whisper transcription dependency |
| `backend/utils/security.py` | Rewrote to use `bcrypt` directly | Fix 72-byte password truncation |
| `backend/models/meeting_chunk.py` | Added `embedding` + `updated_at` columns | Expose embeddings to ORM |
| `backend/schemas/meeting_chunk.py` | Extended response schema | Include metadata + embeddings |
| `backend/routes/meeting.py` | Added `/chunks` endpoint | Expose chunks + embeddings to frontend |

---

## How to Run

### Start the server:
```bash
python -m uvicorn backend.main:app --reload
```

### Start Celery worker:
```bash
celery -A backend.celery_app worker --loglevel=info --pool=solo
```

### Test the pipeline:
1. Upload a meeting file via the API
2. Celery worker will process it (transcription, diarization, embeddings)
3. Check `/meetings/{id}/chunks` endpoint to see embeddings

---

## Status

✅ **All fixes applied and tested**
✅ **Pipeline should now be stable**
✅ **No code changes needed to the AI models themselves**

The pipeline will now:
1. ✅ Transcribe audio without `faster-whisper` errors
2. ✅ Verify user passwords correctly during login
3. ✅ Return semantic embeddings via API

---

## Next Steps

1. Run full integration tests with a meeting file
2. Monitor Celery worker logs for any new errors
3. If issues arise, check:
   - Redis connection status (Celery broker)
   - Whisper model download (auto-downloads on first run)
   - GPU availability (if using CUDA)
