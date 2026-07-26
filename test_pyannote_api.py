#!/usr/bin/env python3
"""Test pyannote.audio 4.x API to understand the return type."""

import sys
import torch
import numpy as np
from pyannote.audio import Pipeline
from backend.config import settings

# Check version
import pyannote.audio
print(f"pyannote.audio version: {pyannote.audio.__version__}")

# Load pipeline
try:
    pipeline = Pipeline.from_pretrained(
        settings.DIARIZATION_MODEL,
        token=settings.HF_TOKEN,
    )
    device_str = "cuda" if torch.cuda.is_available() else "cpu"
    pipeline.to(torch.device(device_str))
    print(f"Pipeline loaded on {device_str}")
except Exception as e:
    print(f"Failed to load pipeline: {e}")
    sys.exit(1)

# Create a simple sine wave (mono, 16kHz, 5 seconds)
sample_rate = 16000
duration_s = 5
n_samples = sample_rate * duration_s

# Generate a simple tone
t = np.linspace(0, duration_s, n_samples, dtype=np.float32)
waveform_data = np.sin(2 * np.pi * 200 * t)  # 200 Hz sine wave
waveform_data = waveform_data.astype(np.float32)
waveform_data = np.atleast_2d(waveform_data)  # (1, n_samples)

print(f"Waveform shape: {waveform_data.shape}, dtype: {waveform_data.dtype}")

# Convert to torch
waveform_torch = torch.from_numpy(waveform_data).to(torch.device(device_str), dtype=torch.float32)
print(f"Torch waveform shape: {waveform_torch.shape}, dtype: {waveform_torch.dtype}, device: {waveform_torch.device}")

# Create the audio dict
audio_dict = {
    "waveform": waveform_torch,
    "sample_rate": sample_rate,
}

# Call the pipeline
print("\nCalling pipeline...")
result = pipeline(audio_dict, num_speakers=2)

print(f"\nResult type: {type(result)}")
print(f"Result repr: {repr(result)[:200]}")
print(f"Result dir: {[m for m in dir(result) if not m.startswith('_')][:20]}")

# Check for methods
has_for_json = hasattr(result, "for_json")
has_itertracks = hasattr(result, "itertracks")
print(f"\nHas .for_json(): {has_for_json}")
print(f"Has .itertracks(): {has_itertracks}")

# Try to get the output
if has_for_json:
    print("\nTrying .for_json()...")
    try:
        json_output = result.for_json()
        print(f"for_json() result type: {type(json_output)}")
        print(f"for_json() content: {json_output}")
    except Exception as e:
        print(f"for_json() failed: {e}")

if has_itertracks:
    print("\nTrying .itertracks()...")
    try:
        for turn, _, raw_label in result.itertracks(yield_label=True):
            print(f"  {raw_label}: {turn.start:.2f}s - {turn.end:.2f}s")
    except Exception as e:
        print(f"itertracks() failed: {e}")

print("\n✓ Test complete")
