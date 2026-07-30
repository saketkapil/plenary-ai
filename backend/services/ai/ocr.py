"""
backend/services/ai/ocr.py

OCR module for extracting on-screen text from meeting video frames.

Engine priority (resolved once, cached):
  1. EasyOCR  — pure PyTorch, no system libs, works on CPU and GPU
  2. PaddleOCR — attempted only if EasyOCR is unavailable; skipped on
                  PaddlePaddle ≥ 3.x on Windows due to an oneDNN/PIR
                  runtime bug (ConvertPirAttribute2RuntimeAttribute)
  3. Tesseract — last resort; requires the tesseract binary on PATH

Responsibilities:
- Detect whether the input has a video stream (skip OCR for audio-only)
- Sample one frame per OCR_FRAME_INTERVAL_SECONDS via OpenCV
- Run the resolved engine on every sampled frame
- Deduplicate consecutive frames with identical text
- Return timestamped OCRFrame objects

Public API:
    service = OCRService()
    result: OCRResult = service.extract(media_path, work_dir)
"""

from __future__ import annotations

import hashlib
import logging
import warnings
from pathlib import Path
from typing import List, Optional, Tuple

from backend.config import settings
from backend.services.ai.models import OCRFrame, OCRResult
from backend.services.ai.utils import resolve_device, seconds_to_hhmmss, timed_stage

logger = logging.getLogger(__name__)

# Minimum character count to treat a frame as containing useful text
_MIN_TEXT_LENGTH = 5

# Audio-only file extensions — never have a video stream
_AUDIO_ONLY_SUFFIXES = {".mp3", ".wav", ".m4a", ".ogg", ".flac", ".aac"}


class OCRService:
    """
    Extracts on-screen text from video frames.

    Lazy engine initialisation: the first call to ``extract()`` resolves and
    caches the best available OCR engine.  Subsequent calls reuse it.
    """

    def __init__(self) -> None:
        self._engine: Optional[str] = None
        # EasyOCR Reader instance (cached after first init)
        self._easyocr_reader: Optional[object] = None
        # PaddleOCR instance (cached after first init, fallback only)
        self._paddle: Optional[object] = None

    # ------------------------------------------------------------------
    # Public interface
    # ------------------------------------------------------------------

    def extract(self, media_path: Path, work_dir: Path) -> OCRResult:
        """
        Extract text from *media_path*.

        Audio-only files return an empty OCRResult immediately.

        Parameters
        ----------
        media_path : Path
            Source file — video (mp4, mov, …) or audio.
        work_dir : Path
            Directory for temporarily stored frame images.

        Returns
        -------
        OCRResult
        """
        with timed_stage("ocr"):
            if not self._has_video_stream(media_path):
                logger.info(
                    "No video stream detected in '%s' — skipping OCR",
                    media_path.name,
                )
                return OCRResult(
                    frames=[],
                    engine_used="none",
                    total_frames_sampled=0,
                    frames_with_text=0,
                )

            engine = self._resolve_engine()

            frames_dir = work_dir / "ocr_frames"
            frames_dir.mkdir(parents=True, exist_ok=True)

            frame_paths = self._sample_frames(media_path, frames_dir)
            logger.info(
                "Sampled %d frames from '%s' (interval=%.1fs)",
                len(frame_paths),
                media_path.name,
                settings.OCR_FRAME_INTERVAL_SECONDS,
            )

            ocr_frames: List[OCRFrame] = []
            prev_hash: Optional[str] = None

            for frame_path, ts_seconds in frame_paths:
                text, confidence = self._run_ocr(frame_path, engine)

                if len(text.strip()) < _MIN_TEXT_LENGTH:
                    continue

                # Skip frames whose text is identical to the previous one
                text_hash = _text_hash(text)
                if text_hash == prev_hash:
                    continue
                prev_hash = text_hash

                ocr_frames.append(
                    OCRFrame(
                        timestamp=seconds_to_hhmmss(ts_seconds),
                        timestamp_seconds=ts_seconds,
                        text=text.strip(),
                        confidence=confidence,
                    )
                )

            logger.info(
                "OCR complete — engine='%s', sampled=%d, with_text=%d",
                engine,
                len(frame_paths),
                len(ocr_frames),
            )

            return OCRResult(
                frames=ocr_frames,
                engine_used=engine,
                total_frames_sampled=len(frame_paths),
                frames_with_text=len(ocr_frames),
            )

    # ------------------------------------------------------------------
    # Engine resolution (tried once, result cached in self._engine)
    # ------------------------------------------------------------------

    def _resolve_engine(self) -> str:
        """Return the name of the first successfully initialised OCR engine."""
        if self._engine is not None:
            return self._engine

        preferred = settings.OCR_ENGINE.lower()

        # --- EasyOCR (primary / default) --------------------------------
        # Try EasyOCR first regardless of settings.OCR_ENGINE because
        # PaddleOCR 3.7 / PaddlePaddle 3.x crashes on Windows at inference
        # time (oneDNN PIR bug). EasyOCR is pure PyTorch and reliable.
        if self._init_easyocr():
            self._engine = "easyocr"
            return self._engine

        # --- PaddleOCR (secondary) -------------------------------------
        # Only attempt if EasyOCR is unavailable.  Catches the runtime
        # oneDNN crash during a warm-up predict so init_paddle returns False
        # instead of raising unexpectedly mid-pipeline.
        if self._init_paddle():
            self._engine = "paddleocr"
            return self._engine

        # --- Tesseract (last resort) ------------------------------------
        if self._init_tesseract():
            self._engine = "tesseract"
            return self._engine

        raise RuntimeError(
            "No OCR engine is available.\n"
            "Install at least one of:\n"
            "  pip install easyocr          (recommended)\n"
            "  pip install pytesseract  +  Tesseract binary on PATH\n"
            "  pip install paddleocr        (may not work on Windows)"
        )

    # --- EasyOCR init --------------------------------------------------

    def _init_easyocr(self) -> bool:
        try:
            import easyocr  # type: ignore

            device = resolve_device()
            use_gpu = device == "cuda"

            # Store models in the project model cache so they are not
            # re-downloaded on every environment rebuild.
            model_dir = str(
                (Path(settings.AI_MODEL_CACHE_DIR) / "easyocr").resolve()
            )

            logger.info(
                "Initialising EasyOCR (lang='%s', gpu=%s)",
                settings.OCR_LANGUAGE,
                use_gpu,
            )

            self._easyocr_reader = easyocr.Reader(
                [settings.OCR_LANGUAGE],
                gpu=use_gpu,
                model_storage_directory=model_dir,
                verbose=False,
            )
            logger.info("EasyOCR initialised successfully")
            return True

        except Exception as exc:
            logger.warning("EasyOCR initialisation failed: %s", exc)
            return False

    # --- PaddleOCR init ------------------------------------------------

    def _init_paddle(self) -> bool:
        """
        Attempt to initialise PaddleOCR 3.x with the new constructor API.

        PaddleOCR 3.7 on Windows crashes inside the Paddle predictor
        (oneDNN PIR bug) when ``predict()`` is first called, not at init
        time.  A warm-up call here catches that crash so the engine is
        correctly marked unavailable instead of blowing up mid-pipeline.
        """
        try:
            import warnings as _w
            import numpy as _np
            from paddleocr import PaddleOCR  # type: ignore

            # PaddleOCR 3.x dropped use_gpu / use_angle_cls; use the new API.
            # The version branch guards against partial upgrades.
            try:
                import paddleocr as _poc
                _ver = tuple(int(x) for x in _poc.__version__.split(".")[:2])
            except Exception:
                _ver = (0, 0)

            if _ver >= (3, 0):
                # New API — no use_gpu, no use_angle_cls
                self._paddle = PaddleOCR(
                    lang=settings.OCR_LANGUAGE,
                    use_textline_orientation=True,
                )
            else:
                # Legacy API (PaddleOCR 2.x)
                self._paddle = PaddleOCR(
                    use_angle_cls=True,
                    lang=settings.OCR_LANGUAGE,
                    use_gpu=False,
                    show_log=False,
                )

            # Warm-up call to detect the oneDNN crash before the pipeline runs
            _dummy = _np.ones((50, 200, 3), dtype=_np.uint8) * 255
            with _w.catch_warnings():
                _w.simplefilter("ignore")
                self._paddle.predict(_dummy)  # type: ignore[union-attr]

            logger.info(
                "PaddleOCR initialised (version %s)",
                ".".join(str(x) for x in _ver),
            )
            return True

        except Exception as exc:
            logger.warning(
                "PaddleOCR not available (%s) — will try next engine", exc
            )
            self._paddle = None
            return False

    # --- Tesseract init ------------------------------------------------

    def _init_tesseract(self) -> bool:
        try:
            import pytesseract  # type: ignore

            if settings.TESSERACT_PATH:
                pytesseract.pytesseract.tesseract_cmd = settings.TESSERACT_PATH

            pytesseract.get_tesseract_version()  # smoke-test
            logger.info("Tesseract OCR initialised")
            return True

        except Exception as exc:
            logger.warning("Tesseract not available: %s", exc)
            return False

    # ------------------------------------------------------------------
    # Video stream detection
    # ------------------------------------------------------------------

    def _has_video_stream(self, media_path: Path) -> bool:
        """Return True only if the file contains a video track.

        Uses cv2 first; falls back to ffprobe when cv2 reports zero frames
        (which happens for some H.264/AAC MP4s where OpenCV cannot read the
        codec but the file clearly has a video stream).
        """
        if media_path.suffix.lower() in _AUDIO_ONLY_SUFFIXES:
            return False

        # --- Primary: OpenCV -------------------------------------------
        try:
            import cv2  # type: ignore

            cap = cv2.VideoCapture(str(media_path))
            has_video = (
                cap.isOpened()
                and cap.get(cv2.CAP_PROP_FRAME_COUNT) > 0
                and cap.get(cv2.CAP_PROP_FRAME_WIDTH) > 0
            )
            cap.release()
            if has_video:
                return True
            # cv2 opened the file but reports 0 frames — fall through to ffprobe
        except Exception:
            pass

        # --- Fallback: ffprobe -----------------------------------------
        # Handles MP4 files where cv2 cannot read the codec (e.g. H.264 on
        # some macOS builds) but ffprobe can inspect the container metadata.
        try:
            import subprocess
            import json as _json

            ffprobe_cmd = settings.FFMPEG_PATH.replace("ffmpeg", "ffprobe") if settings.FFMPEG_PATH else "ffprobe"
            result = subprocess.run(
                [
                    ffprobe_cmd,
                    "-v", "quiet",
                    "-print_format", "json",
                    "-show_streams",
                    str(media_path),
                ],
                capture_output=True,
                text=True,
                timeout=10,
            )
            if result.returncode == 0:
                probe = _json.loads(result.stdout)
                streams = probe.get("streams", [])
                has_video = any(
                    s.get("codec_type") == "video" for s in streams
                )
                if has_video:
                    logger.debug(
                        "[ocr] ffprobe confirmed video stream in '%s'",
                        media_path.name,
                    )
                return has_video
        except Exception as exc:
            logger.debug("[ocr] ffprobe fallback failed (%s)", exc)

        return False

    # ------------------------------------------------------------------
    # Frame sampling
    # ------------------------------------------------------------------

    def _sample_frames(
        self, video_path: Path, frames_dir: Path
    ) -> List[Tuple[Path, float]]:
        """
        Seek through *video_path* and save one JPEG every
        ``OCR_FRAME_INTERVAL_SECONDS`` seconds.

        Returns a list of (jpeg_path, timestamp_seconds) tuples.
        """
        try:
            import cv2  # type: ignore
        except ImportError as exc:
            raise RuntimeError(
                "opencv-python is required for frame sampling. "
                "Run: pip install opencv-python"
            ) from exc

        cap = cv2.VideoCapture(str(video_path))
        fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        interval_frames = max(1, int(fps * settings.OCR_FRAME_INTERVAL_SECONDS))

        sampled: List[Tuple[Path, float]] = []
        frame_idx = 0

        while frame_idx < total_frames:
            cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
            ret, frame = cap.read()
            if not ret:
                break

            ts_seconds = frame_idx / fps
            frame_path = frames_dir / f"frame_{frame_idx:08d}.jpg"
            cv2.imwrite(
                str(frame_path), frame, [cv2.IMWRITE_JPEG_QUALITY, 85]
            )
            sampled.append((frame_path, ts_seconds))
            frame_idx += interval_frames

        cap.release()
        return sampled

    # ------------------------------------------------------------------
    # Per-frame OCR dispatch
    # ------------------------------------------------------------------

    def _run_ocr(
        self, frame_path: Path, engine: str
    ) -> Tuple[str, float]:
        """Dispatch to the correct engine. Returns (text, confidence)."""
        if engine == "easyocr":
            return self._easyocr_ocr(frame_path)
        if engine == "paddleocr":
            return self._paddle_ocr(frame_path)
        if engine == "tesseract":
            return self._tesseract_ocr(frame_path)
        return "", 0.0

    # --- EasyOCR per-frame ---------------------------------------------

    def _easyocr_ocr(self, frame_path: Path) -> Tuple[str, float]:
        """
        Run EasyOCR on *frame_path* with thread-based timeout.

        EasyOCR can hang on certain images. We use a 30-second timeout
        to prevent blocking the entire pipeline.

        EasyOCR returns: list of ([bbox_pts], text, confidence)
        We join all detected text blocks and average the confidences.
        """
        import threading
        
        result_container = {"result": None, "error": None}
        
        def run_easyocr():
            try:
                result_container["result"] = self._easyocr_reader.readtext(  # type: ignore[union-attr]
                    str(frame_path),
                    detail=1,          # include bbox + confidence
                    paragraph=False,   # one item per text block
                )
            except Exception as exc:
                result_container["error"] = exc
        
        try:
            thread = threading.Thread(target=run_easyocr, daemon=False)
            thread.start()
            thread.join(timeout=30)  # 30-second timeout per frame
            
            if thread.is_alive():
                logger.warning("EasyOCR timeout on %s (>30s) — skipping", frame_path.name)
                return "", 0.0
            
            if result_container["error"]:
                logger.debug("EasyOCR frame error (%s): %s", frame_path.name, result_container["error"])
                return "", 0.0
            
            result = result_container["result"]
            if not result:
                return "", 0.0

            lines: List[str] = []
            confs: List[float] = []

            for item in result:
                # item format: ([bbox], text_str, confidence_float)
                if len(item) >= 3:
                    text = str(item[1]).strip()
                    conf = float(item[2])
                    if text:
                        lines.append(text)
                        confs.append(conf)

            combined = "\n".join(lines)
            avg_conf = sum(confs) / len(confs) if confs else 0.0
            return combined, round(avg_conf, 4)

        except Exception as exc:
            logger.debug("EasyOCR frame error (%s): %s", frame_path.name, exc)
            return "", 0.0

    # --- PaddleOCR per-frame -------------------------------------------

    def _paddle_ocr(self, frame_path: Path) -> Tuple[str, float]:
        """
        Run PaddleOCR 3.x on *frame_path* using the new predict() API.

        PaddleOCR 3.x result structure:
          list of dicts with key 'rec_texts' (list[str]) and
          'rec_scores' (list[float]).
        """
        try:
            import warnings as _w
            with _w.catch_warnings():
                _w.simplefilter("ignore")
                results = self._paddle.predict(str(frame_path))  # type: ignore[union-attr]

            if not results:
                return "", 0.0

            lines: List[str] = []
            confs: List[float] = []

            for res in results:
                if not isinstance(res, dict):
                    continue
                # PaddleOCR 3.x keys
                texts = res.get("rec_texts") or res.get("text", [])
                scores = res.get("rec_scores") or res.get("confidence", [])

                for t, s in zip(texts, scores):
                    t = str(t).strip()
                    if t:
                        lines.append(t)
                        try:
                            confs.append(float(s))
                        except (TypeError, ValueError):
                            confs.append(0.0)

            combined = "\n".join(lines)
            avg_conf = sum(confs) / len(confs) if confs else 0.0
            return combined, round(avg_conf, 4)

        except Exception as exc:
            logger.debug("PaddleOCR frame error (%s): %s", frame_path.name, exc)
            return "", 0.0

    # --- Tesseract per-frame -------------------------------------------

    def _tesseract_ocr(self, frame_path: Path) -> Tuple[str, float]:
        """Run Tesseract on *frame_path* via pytesseract."""
        try:
            import pytesseract  # type: ignore
            from PIL import Image  # type: ignore

            img = Image.open(str(frame_path))
            data = pytesseract.image_to_data(
                img,
                output_type=pytesseract.Output.DICT,
                config="--psm 6",
            )

            texts: List[str] = []
            confs: List[float] = []

            for i, conf_raw in enumerate(data["conf"]):
                try:
                    c = float(conf_raw)
                except (ValueError, TypeError):
                    continue
                if c >= 0:
                    word = str(data["text"][i]).strip()
                    if word:
                        texts.append(word)
                        confs.append(c / 100.0)

            combined = " ".join(texts)
            avg_conf = sum(confs) / len(confs) if confs else 0.0
            return combined, round(avg_conf, 4)

        except Exception as exc:
            logger.debug("Tesseract frame error (%s): %s", frame_path.name, exc)
            return "", 0.0


# ------------------------------------------------------------------
# Module-level utility
# ------------------------------------------------------------------

def _text_hash(text: str) -> str:
    """Short MD5 hash of normalised text, used for consecutive-frame dedup."""
    normalised = " ".join(text.lower().split())
    return hashlib.md5(normalised.encode()).hexdigest()
