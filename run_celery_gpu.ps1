# run_celery_gpu.ps1
# Starts Celery worker with GPU support on Windows
# Sets CUDA and FFmpeg environment variables needed for TorchCodec + pyannote

# Fix FFmpeg 7 compatibility (TorchCodec 0.7.0 needs FFmpeg 4-7, not 8)
$ffmpeg7Bin = "C:\Users\Acer\plenary-ai-clean\ffmpeg7-bin"
$env:PATH = "$ffmpeg7Bin;$env:PATH"

# Set CUDA environment
$env:CUDA_HOME = "C:\Program Files\NVIDIA GPU Computing Toolkit\CUDA\v12.9"
$env:PATH = "$env:CUDA_HOME\bin;$env:PATH"
$env:LD_LIBRARY_PATH = "$env:CUDA_HOME\lib\x64"

# Activate venv
.\venv\Scripts\Activate.ps1

Write-Host "=== Starting Celery with GPU Support ==="
Write-Host "FFmpeg 7.1 active (TorchCodec compatible)"
Write-Host "CUDA environment configured"
Write-Host "Starting worker..."

# Run Celery
celery -A backend.celery_app worker --loglevel=info --pool=solo
