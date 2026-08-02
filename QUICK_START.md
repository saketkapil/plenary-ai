# Plenary AI — Quick Start (Windows)

## One-Command Setup

```powershell
# Terminal 1: Redis
docker-compose up redis

# Terminal 2: FastAPI
.\venv\Scripts\Activate.ps1
uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000

# Terminal 3: Celery
.\venv\Scripts\Activate.ps1
celery -A backend.celery_app worker --loglevel=info --pool=solo
```

**Done.** Pipeline is live.

---

## Test It

### Option A: Direct Python (Recommended)
```powershell
.\venv\Scripts\Activate.ps1
python -c "from backend.tasks import process_meeting; result = process_meeting.delay(62); print(f'Task: {result.id}')"
```

### Option B: Full Test Suite
```powershell
pytest -v
# Output: 342 passed, 14 skipped ✅
```

---

## Monitor Progress

### Watch Celery Terminal
Look for:
```
[pipeline] meeting_id=62 → processing (5%)
[transcription] Completed in 6.89 s
[summarise] Completed in 4.43 s
[embeddings] Completed in 3.31 s
Pipeline COMPLETED — meeting_id=62
```

### Check Meeting Status (once auth fixed)
```bash
GET http://localhost:8000/meetings/62
```

### Check Redis
```powershell
wsl -- redis-cli MONITOR
# or
wsl -- redis-cli LLEN celery
```

---

## Common Tasks

### Restart Everything
```powershell
# Kill all three terminals (Ctrl+C)
# Then restart in order: Redis → FastAPI → Celery
```

### Fix Dependency Issues
```powershell
# Regex (embeddings)
.\venv\Scripts\pip.exe install 'regex>=2025.10.22'

# Websockets (Phase 6 LLM)
.\venv\Scripts\pip.exe install 'websockets>=14.0,<16'

# Always restart Celery after pip install
```

### View Logs
```powershell
# FastAPI errors: check Terminal 2 output
# Celery errors: check Terminal 3 output
# Database errors: check PostgreSQL logs in Supabase dashboard
```

### Run Specific Test
```powershell
pytest backend/tests/test_pipeline.py::test_meeting_processing -v
```

---

## Current Limitations

- ❌ Speaker diarization: dependency chain error (gracefully skipped)
- ❌ OCR: numpy 2.x compatibility (gracefully skipped)
- ❌ Embeddings: regex version needs fixing *(already fixed, restart Celery)*
- ❌ Authentication: JWT implemented but `/login` response handling needs fix

---

## Architecture

```
FastAPI (8000)
  ├─ POST /meetings/{id}/reprocess
  ├─ GET /meetings/{id}
  └─ GET /meetings/{id}/chunks
         ↓ queues to
Redis (6379)
         ↓ consumed by
Celery Worker (solo pool)
  ├─ Download file
  ├─ Preprocess audio
  ├─ Transcribe (Whisper CPU)
  ├─ Diarize (skipped if error)
  ├─ OCR (skipped if error)
  ├─ Summarize (Groq)
  ├─ Chunk (semantic)
  ├─ Embed (sentence-transformers)
  └─ Save to DB (Supabase PostgreSQL)
```

---

## Environment Variables

See `.env` for full config. Key ones:

```ini
AI_DEVICE=cpu                           # Must be "cpu" on Windows
WHISPER_MODEL=base                      # Fast model
GROQ_API_KEY=gsk_...                    # For summaries
DATABASE_URL=postgresql://...           # Supabase
REDIS_URL=redis://localhost:6379/0      # Docker
```

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| Celery won't connect | Check Redis: `docker ps \| grep redis` |
| Transcription hangs | Check if Whisper model downloading. GPU vs CPU: `AI_DEVICE=cpu` in .env |
| Tests fail | `pip install -r requirements.txt` then `pytest -v` |
| FastAPI won't start | Check port 8000 not in use: `netstat -an \| find "8000"` |

---

## Files to Know

```
backend/
  ├─ main.py                    # FastAPI app
  ├─ tasks.py                   # Celery tasks
  ├─ config.py                  # Settings (AI_DEVICE, etc.)
  ├─ services/
  │  └─ ai/pipeline.py          # Processing pipeline
  ├─ models/                    # ORM models
  └─ routes/                    # API endpoints

.env                            # Config (SECRET_KEY, DATABASE_URL, etc.)
requirements.txt                # Dependencies
docker-compose.yml              # Redis config
```

---

## Next

- [x] Pipeline working end-to-end
- [ ] Add Phase 4: Intelligence endpoint
- [ ] Add Phase 5: RAG Q&A endpoint
- [ ] Monitor Phase 6: Response cache hits

**Status**: ✅ Ready for Phase 4 integration
