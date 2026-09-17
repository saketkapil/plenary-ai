"""
backend/services/ai/embeddings.py

Embedding Service — Phase 3 Module 4.

Wraps SentenceTransformers to produce dense vector embeddings for
transcript chunks.  The model is loaded lazily on first use to avoid
import-time overhead and to survive environments where the
sentence-transformers / torchcodec DLL chain is broken (the import is
guarded and the service degrades gracefully).

Public API
----------
    svc = EmbeddingService.from_settings()
    vec: List[float]         = svc.generate_embedding("hello world")
    vecs: List[List[float]]  = svc.generate_embeddings_batch(["a", "b"])
"""

from __future__ import annotations

import logging
import time
from typing import List, Optional

from backend.config import settings
from backend.services.ai.utils import resolve_device

logger = logging.getLogger(__name__)

# Module-level model cache — one instance per (model_name, device) pair.
_model_cache: dict[str, object] = {}


def unload_model() -> None:
    """Free the embedding models from GPU memory."""
    global _model_cache
    if _model_cache:
        logger.info("Unloading Embedding models from memory")
        _model_cache.clear()
        import torch
        if torch.cuda.is_available():
            torch.cuda.empty_cache()


class EmbeddingError(Exception):
    """Raised when embedding generation fails and retries are exhausted."""


class EmbeddingService:
    """
    Sentence-level embedding service backed by SentenceTransformers.

    Parameters
    ----------
    model_name : str
        HuggingFace model id, e.g. "sentence-transformers/all-MiniLM-L6-v2".
    device : str
        "cuda" or "cpu".  Resolved automatically when omitted.
    batch_size : int
        Number of texts encoded in a single forward pass.
    max_retries : int
        How many times to retry a failed batch before raising EmbeddingError.
    """

    def __init__(
        self,
        model_name: str,
        device: Optional[str] = None,
        batch_size: int = 32,
        max_retries: int = 2,
    ) -> None:
        self.model_name  = model_name
        self.device      = device or resolve_device()
        self.batch_size  = batch_size
        self.max_retries = max_retries
        self._model      = None   # loaded lazily

    @classmethod
    def from_settings(cls) -> "EmbeddingService":
        """Construct from environment-driven settings."""
        return cls(
            model_name=settings.EMBEDDING_MODEL,
            batch_size=settings.EMBEDDING_BATCH_SIZE,
        )

    # ------------------------------------------------------------------
    # Model loading
    # ------------------------------------------------------------------

    def _load_model(self) -> object:
        """
        Load and cache the SentenceTransformer model.

        The model is stored in a module-level dict so multiple
        EmbeddingService instances with the same model share one copy.
        """
        cache_key = f"{self.model_name}::{self.device}"
        if cache_key in _model_cache:
            return _model_cache[cache_key]

        logger.info(
            "Loading embedding model '%s' on device='%s'",
            self.model_name, self.device,
        )
        try:
            # torchcodec fails to load on Windows when FFmpeg DLLs are absent.
            # transformers (a sentence-transformers dependency) calls
            # importlib.util.find_spec("torchcodec") at import time, which
            # crashes if torchcodec's __spec__ is None.  pyannote loads the
            # real (broken) torchcodec first, so we REPLACE it with a stub
            # that has a proper __spec__ so find_spec won't crash.
            import importlib.util
            import sys
            import types
            _TORCHCODEC_STUBS = [
                "torchcodec",
                "torchcodec._internally_replaced_utils",
                "torchcodec.decoders",
                "torchcodec.decoders._video_decoder",
            ]
            for _mod in _TORCHCODEC_STUBS:
                stub = types.ModuleType(_mod)
                stub.__spec__ = importlib.util.spec_from_loader(  # type: ignore[attr-defined]
                    _mod, loader=None
                )
                stub.__package__ = (  # type: ignore[attr-defined]
                    _mod.rsplit(".", 1)[0] if "." in _mod else _mod
                )
                sys.modules[_mod] = stub  # Replace, not conditionally insert

            from sentence_transformers import SentenceTransformer  # type: ignore
        except Exception as exc:
            raise EmbeddingError(
                f"sentence-transformers could not be imported: {exc}. "
                "Run: pip install sentence-transformers"
            ) from exc

        model_dir = str(__import__("pathlib").Path(settings.AI_MODEL_CACHE_DIR).resolve())

        model = SentenceTransformer(
            self.model_name,
            device=self.device,
            cache_folder=model_dir,
        )
        _model_cache[cache_key] = model
        model_dimension = getattr(
            model,
            "get_embedding_dimension",
            model.get_sentence_embedding_dimension,
        )()
        logger.info("Embedding model loaded — dimension=%d", model_dimension)
        return model

    @property
    def model(self) -> object:
        if self._model is None:
            self._model = self._load_model()
        return self._model

    def unload_model(self) -> None:
        """Free the model from memory."""
        self._model = None
        unload_model()

    @property
    def dimension(self) -> int:
        """Return the vector dimension of the loaded model."""
        try:
            return getattr(
                self.model,
                "get_embedding_dimension",
                self.model.get_sentence_embedding_dimension,
            )()  # type: ignore[union-attr]
        except Exception:
            return settings.EMBEDDING_DIMENSION

    # ------------------------------------------------------------------
    # Single embedding
    # ------------------------------------------------------------------

    def generate_embedding(self, text: str) -> List[float]:
        """
        Encode a single text string and return its embedding vector.

        Parameters
        ----------
        text : str
            Input text (transcript chunk, question, …).

        Returns
        -------
        List[float]
            Dense vector of floats with length == self.dimension.
        """
        results = self.generate_embeddings_batch([text])
        return results[0]

    # ------------------------------------------------------------------
    # Batch embeddings
    # ------------------------------------------------------------------

    def generate_embeddings_batch(
        self, texts: List[str]
    ) -> List[List[float]]:
        """
        Encode a list of texts in batches and return their embeddings.

        Retries the entire batch up to self.max_retries times on failure,
        with an exponential back-off between attempts.

        Parameters
        ----------
        texts : List[str]
            Input texts.

        Returns
        -------
        List[List[float]]
            One embedding vector per input text, in the same order.

        Raises
        ------
        EmbeddingError
            If all retry attempts fail.
        """
        if not texts:
            return []

        # Filter empty strings — encode a placeholder, replace with zeros
        safe_texts = [t if t.strip() else "[empty]" for t in texts]

        last_exc: Optional[Exception] = None

        for attempt in range(1, self.max_retries + 2):
            try:
                logger.debug(
                    "Embedding batch: %d texts (attempt %d)", len(safe_texts), attempt
                )
                # SentenceTransformer.encode() returns a numpy array
                vectors = self.model.encode(  # type: ignore[union-attr]
                    safe_texts,
                    batch_size=self.batch_size,
                    show_progress_bar=False,
                    convert_to_numpy=True,
                    normalize_embeddings=True,   # unit-norm → cosine = dot
                )
                # Convert numpy float32 → plain Python float lists
                result: List[List[float]] = [v.tolist() for v in vectors]
                logger.debug("Embedding batch complete: %d vectors", len(result))
                return result

            except Exception as exc:
                last_exc = exc
                if attempt <= self.max_retries:
                    wait = 2 ** (attempt - 1)
                    logger.warning(
                        "Embedding attempt %d failed (%s) — retrying in %ds",
                        attempt, exc, wait,
                    )
                    time.sleep(wait)

        raise EmbeddingError(
            f"Embedding failed after {self.max_retries + 1} attempts: {last_exc}"
        ) from last_exc
