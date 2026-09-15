# ==============================================================================
# run_production_worker.ps1
# Starts the Plenary AI Local GPU Celery Worker connected to Render Redis
# ==============================================================================

# 1. Configure FFmpeg 7 environment (TorchCodec & Pyannote audio compatibility)
$ffmpeg7Bin = "C:\Users\Acer\plenary-ai-clean\ffmpeg7-bin"
if (Test-Path $ffmpeg7Bin) {
    $env:PATH = "$ffmpeg7Bin;$env:PATH"
}

# 2. Configure CUDA Environment
$cudaHome = "C:\Program Files\NVIDIA GPU Computing Toolkit\CUDA\v12.9"
if (Test-Path $cudaHome) {
    $env:CUDA_HOME = $cudaHome
    $env:PATH = "$env:CUDA_HOME\bin;$env:PATH"
    $env:LD_LIBRARY_PATH = "$env:CUDA_HOME\lib\x64"
}

# 3. Activate Virtual Environment
.\venv\Scripts\Activate.ps1

# 4. Set Production Worker Environment Mode
$env:ENV_FILE = ".env.worker"
$env:PLENARY_WORKER_MODE = "production"

Write-Host "=======================================================" -ForegroundColor Cyan
Write-Host " PLENARY AI — LOCAL GPU PRODUCTION CELERY WORKER" -ForegroundColor Green
Write-Host "=======================================================" -ForegroundColor Cyan
Write-Host "Checking Redis connectivity..." -ForegroundColor Yellow

# 5. Pre-flight Redis connectivity check
python check_redis_ping.py
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Could not connect to Render Redis." -ForegroundColor Red
    Write-Host "Please ensure .env.worker has your Render External Redis URL and your IP is whitelisted on Render." -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "Starting Celery worker (solo pool on RTX 3050)..." -ForegroundColor Green
Write-Host "=======================================================" -ForegroundColor Cyan

# 6. Start Celery Worker
celery -A backend.celery_app worker --loglevel=info --pool=solo
