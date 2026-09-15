# setup_gpu_env.ps1
# Sets up environment for TorchCodec + Pyannote GPU processing
# Fixes the FFmpeg 8 vs TorchCodec 0.7.0 compatibility issue

# Ensure FFmpeg 7 is available first in PATH
$ffmpeg7Bin = "C:\Users\Acer\plenary-ai-clean\ffmpeg7-bin"
$env:PATH = "$ffmpeg7Bin;$env:PATH"

# Activate virtual environment
.\venv\Scripts\Activate.ps1

Write-Host "=== Plenary AI GPU Environment ==="
Write-Host "FFmpeg 7 prioritized in PATH"
Write-Host "Virtual environment activated"
Write-Host "Ready for TorchCodec + Pyannote GPU processing"
Write-Host ""
Write-Host "To verify setup:"
Write-Host "  python -c 'import torchcodec; print(torchcodec.__version__)'"
Write-Host "  python -c 'import torch; print(torch.cuda.is_available())'"