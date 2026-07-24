"""
Comprehensive AI Environment Test Script
Tests all major dependencies for the Meeting Processing Pipeline
"""

import sys
print("=" * 60)
print("AI ENVIRONMENT VERIFICATION TEST")
print("=" * 60)

# Test 1: PyTorch
print("\n[1/10] Testing PyTorch...")
try:
    import torch
    print(f"  ✓ PyTorch {torch.__version__}")
    print(f"  - CUDA Available: {torch.cuda.is_available()}")
    if torch.cuda.is_available():
        print(f"  - CUDA Version: {torch.version.cuda}")
        print(f"  - GPU Device: {torch.cuda.get_device_name(0)}")
except Exception as e:
    print(f"  ✗ PyTorch Error: {e}")
    sys.exit(1)

# Test 2: TorchVision
print("\n[2/10] Testing TorchVision...")
try:
    import torchvision
    print(f"  ✓ TorchVision {torchvision.__version__}")
except Exception as e:
    print(f"  ✗ TorchVision Error: {e}")

# Test 3: TorchAudio
print("\n[3/10] Testing TorchAudio...")
try:
    import torchaudio
    print(f"  ✓ TorchAudio {torchaudio.__version__}")
except Exception as e:
    print(f"  ✗ TorchAudio Error: {e}")

# Test 4: Faster Whisper
print("\n[4/10] Testing Faster Whisper...")
try:
    from faster_whisper import WhisperModel
    import ctranslate2
    print(f"  ✓ Faster Whisper imported successfully")
    print(f"  ✓ CTranslate2 {ctranslate2.__version__}")
except Exception as e:
    print(f"  ✗ Faster Whisper Error: {e}")

# Test 5: Audio Processing Libraries
print("\n[5/10] Testing Audio Libraries...")
try:
    import librosa
    import soundfile
    import pydub
    import noisereduce
    print(f"  ✓ librosa {librosa.__version__}")
    print(f"  ✓ soundfile {soundfile.__version__}")
    print(f"  ✓ pydub imported successfully")
    print(f"  ✓ noisereduce imported successfully")
except Exception as e:
    print(f"  ✗ Audio Libraries Error: {e}")

# Test 6: OpenCV
print("\n[6/10] Testing OpenCV...")
try:
    import cv2
    print(f"  ✓ OpenCV {cv2.__version__}")
except Exception as e:
    print(f"  ✗ OpenCV Error: {e}")

# Test 7: Transformers & Sentence Transformers
print("\n[7/10] Testing Transformers...")
try:
    import transformers
    from sentence_transformers import SentenceTransformer
    print(f"  ✓ Transformers {transformers.__version__}")
    print(f"  ✓ Sentence Transformers imported")
except Exception as e:
    print(f"  ✗ Transformers Error: {e}")

# Test 8: PaddleOCR
print("\n[8/10] Testing PaddleOCR...")
try:
    import paddleocr
    import paddle
    print(f"  ✓ PaddleOCR {paddleocr.__version__}")
    print(f"  ✓ PaddlePaddle {paddle.__version__}")
except Exception as e:
    print(f"  ✗ PaddleOCR Error: {e}")

# Test 9: Scientific Computing
print("\n[9/10] Testing Scientific Libraries...")
try:
    import numpy
    import scipy
    import sklearn
    import pandas
    print(f"  ✓ NumPy {numpy.__version__}")
    print(f"  ✓ SciPy {scipy.__version__}")
    print(f"  ✓ scikit-learn {sklearn.__version__}")
    print(f"  ✓ Pandas {pandas.__version__}")
except Exception as e:
    print(f"  ✗ Scientific Libraries Error: {e}")

# Test 10: Additional ML Libraries
print("\n[10/10] Testing Additional ML Libraries...")
try:
    import onnxruntime
    print(f"  ✓ ONNX Runtime {onnxruntime.__version__}")
except Exception as e:
    print(f"  ✗ Additional ML Libraries Error: {e}")

print("\n" + "=" * 60)
print("ENVIRONMENT TEST COMPLETED")
print("=" * 60)
print("\nNext Steps:")
print("1. Install FFmpeg system-wide: https://ffmpeg.org/download.html")
print("2. (Optional) Install Tesseract OCR")
print("3. Get Hugging Face token: https://huggingface.co/settings/tokens")
print("4. Update .env with configuration")
print("5. Ready to begin AI pipeline implementation!")
