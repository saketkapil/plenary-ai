"""
backend/services/ai/utils.py

Shared utilities used across all AI pipeline modules.

Includes:
- FFmpeg binary resolution
- Temporary directory / file management
- Timing context manager
- Seconds ↔ HH:MM:SS conversion
- Device selection (CUDA / CPU)
- Safe JSON serialisation
"""

from __future__ import annotations

import json
import logging
import os
import shutil
import tempfile
import time
import uuid
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Generator, List, Optional

from backend.config import settings

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Device selection
# ---------------------------------------------------------------------------

def setup_cuda_dll_path() -> None:
    """Ensure CUDA DLLs from torch are discoverable by ctranslate2 on Windows."""
    if os.name == "nt":
        try:
            import torch  # type: ignore
            torch_lib = str(Path(torch.__file__).parent / "lib")
            if os.path.exists(torch_lib):
                if hasattr(os, "add_dll_directory"):
                    os.add_dll_directory(torch_lib)
                os.environ["PATH"] = torch_lib + os.pathsep + os.environ.get("PATH", "")
        except Exception:
            pass


# Automatically initialize CUDA DLL path on Windows
setup_cuda_dll_path()


def resolve_device() -> str:
    """
    Return 'cuda' if a CUDA-capable GPU is available and settings allow it,
    otherwise 'cpu'.

    Reads settings.AI_DEVICE:
        "auto"  → detect at runtime
        "cuda"  → force GPU (will raise at model-load time if unavailable)
        "cpu"   → force CPU
    """
    setup_cuda_dll_path()

    if settings.AI_DEVICE == "cpu":
        return "cpu"

    if settings.AI_DEVICE == "cuda":
        return "cuda"

    # "auto" — try to import torch and probe CUDA
    try:
        import torch  # type: ignore
        if torch.cuda.is_available():
            device_name = torch.cuda.get_device_name(0)
            logger.info("CUDA device detected: %s — using GPU", device_name)
            return "cuda"
    except ImportError:
        pass

    logger.info("No CUDA device found — using CPU")
    return "cpu"


# ---------------------------------------------------------------------------
# FFmpeg path resolution
# ---------------------------------------------------------------------------

def get_ffmpeg_path() -> str:
    """
    Return the absolute path to the ffmpeg binary.

    Resolution order:
    1. settings.FFMPEG_PATH (explicit .env override)
    2. shutil.which("ffmpeg") (system PATH)
    3. Raise RuntimeError if not found
    """
    if settings.FFMPEG_PATH:
        candidate = Path(settings.FFMPEG_PATH)
        if candidate.exists():
            return str(candidate)
        logger.warning(
            "FFMPEG_PATH '%s' does not exist — falling back to PATH lookup",
            settings.FFMPEG_PATH,
        )

    found = shutil.which("ffmpeg")
    if found:
        return found

    raise RuntimeError(
        "ffmpeg binary not found. Install FFmpeg and add it to your PATH, "
        "or set FFMPEG_PATH in .env."
    )


def get_ffprobe_path() -> str:
    """Return the absolute path to the ffprobe binary (same directory as ffmpeg)."""
    if settings.FFMPEG_PATH:
        # ffprobe lives beside ffmpeg
        ffmpeg_dir = Path(settings.FFMPEG_PATH).parent
        candidate = ffmpeg_dir / ("ffprobe.exe" if os.name == "nt" else "ffprobe")
        if candidate.exists():
            return str(candidate)

    found = shutil.which("ffprobe")
    if found:
        return found

    # Try same directory as ffmpeg
    try:
        ffmpeg = get_ffmpeg_path()
        ffprobe = Path(ffmpeg).parent / ("ffprobe.exe" if os.name == "nt" else "ffprobe")
        if ffprobe.exists():
            return str(ffprobe)
    except RuntimeError:
        pass

    raise RuntimeError(
        "ffprobe binary not found. It should ship alongside ffmpeg."
    )


# ---------------------------------------------------------------------------
# Temporary directory management
# ---------------------------------------------------------------------------

class TempWorkspace:
    """
    A self-cleaning temporary directory scoped to one pipeline run.

    Usage::

        with TempWorkspace(meeting_id=42) as ws:
            audio_path = ws.path / "audio.wav"
            ...
        # Directory is deleted here

    Also supports explicit cleanup via ws.cleanup() for non-context use.
    """

    def __init__(self, meeting_id: int) -> None:
        self.meeting_id = meeting_id
        base = Path(settings.AI_TEMP_FOLDER).resolve()
        base.mkdir(parents=True, exist_ok=True)
        self._dir = base / f"meeting_{meeting_id}_{uuid.uuid4().hex[:8]}"
        self._dir.mkdir(parents=True, exist_ok=True)
        logger.debug("TempWorkspace created: %s", self._dir)

    @property
    def path(self) -> Path:
        return self._dir

    def subdir(self, name: str) -> Path:
        """Create and return a named sub-directory inside the workspace."""
        d = self._dir / name
        d.mkdir(parents=True, exist_ok=True)
        return d

    def cleanup(self) -> None:
        if self._dir.exists():
            shutil.rmtree(self._dir, ignore_errors=True)
            logger.debug("TempWorkspace cleaned up: %s", self._dir)

    def __enter__(self) -> "TempWorkspace":
        return self

    def __exit__(self, *_: Any) -> None:
        self.cleanup()


# ---------------------------------------------------------------------------
# Timing
# ---------------------------------------------------------------------------

@contextmanager
def timed_stage(stage_name: str) -> Generator[None, None, None]:
    """
    Context manager that logs how long a pipeline stage took.

    Usage::

        with timed_stage("transcription"):
            result = service.transcribe(audio_path)
    """
    start = time.perf_counter()
    logger.info("[%s] Starting", stage_name)
    try:
        yield
    finally:
        elapsed = time.perf_counter() - start
        logger.info("[%s] Completed in %.2f s", stage_name, elapsed)


# ---------------------------------------------------------------------------
# Time formatting helpers
# ---------------------------------------------------------------------------

def seconds_to_hhmmss(seconds: float) -> str:
    """Convert a float number of seconds to 'HH:MM:SS' string."""
    total = int(seconds)
    h = total // 3600
    m = (total % 3600) // 60
    s = total % 60
    return f"{h:02d}:{m:02d}:{s:02d}"


def hhmmss_to_seconds(timestamp: str) -> float:
    """Convert 'HH:MM:SS' or 'MM:SS' string to float seconds."""
    parts = timestamp.strip().split(":")
    if len(parts) == 3:
        h, m, s = int(parts[0]), int(parts[1]), float(parts[2])
        return h * 3600 + m * 60 + s
    if len(parts) == 2:
        m, s = int(parts[0]), float(parts[1])
        return m * 60 + s
    return float(parts[0])


# ---------------------------------------------------------------------------
# Safe JSON serialisation
# ---------------------------------------------------------------------------

def safe_json_dumps(obj: Any) -> str:
    """
    Serialise *obj* to a JSON string, converting any non-serialisable types
    (e.g. numpy float32) to their Python equivalents before encoding.
    """

    def _default(o: Any) -> Any:
        # numpy / torch scalars
        try:
            return float(o)
        except (TypeError, ValueError):
            pass
        try:
            return int(o)
        except (TypeError, ValueError):
            pass
        return str(o)

    return json.dumps(obj, default=_default, ensure_ascii=False)


# ---------------------------------------------------------------------------
# File download from storage
# ---------------------------------------------------------------------------

def download_meeting_file(file_key: str, dest_dir: Path) -> Path:
    """
    Download the meeting file from Supabase Storage (or local fallback)
    to *dest_dir* and return the local path.

    Uses the existing storage_service so the same local-fallback logic applies.
    """
    from backend.services import storage_service  # avoid circular imports

    # Derive a reasonable local filename from the object key
    filename = Path(file_key).name
    dest_path = dest_dir / filename

    # Try Supabase first; fall through to local storage fallback
    try:
        from backend.config import settings as cfg
        from supabase import create_client  # type: ignore

        client = create_client(cfg.SUPABASE_URL, cfg.SUPABASE_SERVICE_ROLE_KEY)
        data = client.storage.from_(cfg.SUPABASE_STORAGE_BUCKET).download(file_key)
        dest_path.write_bytes(data)
        logger.info("Downloaded '%s' from Supabase Storage → %s", file_key, dest_path)
        return dest_path

    except Exception as exc:
        logger.warning(
            "Supabase download failed for '%s' (%s) — trying local fallback",
            file_key, exc,
        )

    # Local fallback: file is stored under LOCAL_STORAGE_ROOT
    local_src = storage_service.get_local_file_path(file_key)
    if local_src.exists():
        shutil.copy2(local_src, dest_path)
        logger.info("Copied local fallback file %s → %s", local_src, dest_path)
        return dest_path

    raise FileNotFoundError(
        f"Meeting file '{file_key}' not found in Supabase Storage or local fallback."
    )
