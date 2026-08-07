# Plenary AI - Startup Guide

## Prerequisites
- Docker Desktop running
- Python 3.11+ with venv activated: `.\venv\Scripts\Activate.ps1`
- Port 8000, 6379 available

## Start the 3-Process Stack

### Terminal 1: Redis (Docker)
```powershell
docker-compose up redis
```
Expected: `Ready to accept connections tcp`

### Terminal 2: FastAPI Server
```powershell
.\venv\Scripts\Activate.ps1
uvicorn backend.main:app --reload
```
Expected: `Application startup complete`

### Terminal 3: Celery Worker
```powershell
.\venv\Scripts\Activate.ps1
celery -A backend.celery_app worker --loglevel=info --pool=solo
```
Expected: `celery@DESKTOP-9DCLLBT ready`

## Process Meetings


### Option 1: Direct Python (Recommended - Works Now)
```powershell
python -c "
from backend.tasks import process_meeting
result = process_meeting.delay(meeting_id)
print(f'Task queued: {result.id}')
"
```

### Option 2: FastAPI HTTP (When HTTP Issue Fixed)
```bash
POST http://localhost:8000/meetings/{id}/reprocess
```

## Monitor Progress
- Watch Terminal 3 for Celery logs
- Check meeting status: `GET /meetings/{id}` (once HTTP working)
- View Redis: `wsl -- redis-cli MONITOR`

## Key Files
- `docker-compose.yml` - Redis container config
- `backend/celery_app.py` - Celery setup (Windows: --pool=solo)
- `backend/tasks.py` - Task definitions
- `.env` - Configuration (CELERY_TASK_ALWAYS_EAGER=False)

## Common Commands

```powershell
# Verify Redis
wsl -- redis-cli PING

# Verify Celery broker connection
.\venv\Scripts\Activate.ps1
python -c "from backend.celery_app import celery_app; from kombu import Connection; c = Connection(celery_app.conf.broker_url); c.connect(); print('OK'); c.close()"

# Check queued tasks
wsl -- redis-cli LLEN celery

# View task results
wsl -- redis-cli KEYS "celery-task-meta-*"
```

## Architecture
```
FastAPI (Port 8000)
    ↓ (queues tasks)
Redis (Port 6379)
    ↓ (polls tasks)
Celery Worker
    ↓ (processes)
Transcript + Embeddings + Intelligence
```

## Status
- ✅ Redis/Celery: Working perfectly
- ✅ Background processing: Working
- ✅ Audio transcription: Working
- ✅ Task execution: Working
- ⚠ FastAPI HTTP: Hangs on first request (use Python scripts)
# When installing new packages, always use a clean pip install:
pip install --upgrade pip
pip install -r requirements.txt

# NOT just:
pip install <new-package>  # ❌ Can corrupt existing deps

# If something breaks, rebuild:
rm -r venv && python -m venv venv && pip install -r requirements.txt
