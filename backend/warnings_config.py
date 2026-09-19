"""
backend/warnings_config.py

Centralised warning suppression — import this module BEFORE any heavy
third-party imports (pyannote, torch, transformers) to ensure all filters
are registered before those packages fire their startup warnings.

This module is intentionally side-effect-only: importing it applies the
filters globally for the current process.
"""
import warnings

# pyannote.audio 4.x emits this on every startup when torchcodec FFmpeg DLLs
# are missing. We bypass torchcodec entirely (audio pre-loaded via soundfile).
# The exact message changes based on which torchcodec class fails to import,
# so we filter by the common prefix.
warnings.filterwarnings(
    "ignore",
    message="torchcodec is not installed correctly",
    category=UserWarning,
)
warnings.filterwarnings(
    "ignore",
    message=".*cannot import name.*from 'torchcodec",
    category=UserWarning,
)

# Benign pyannote pooling numerical warning (GPU/CPU floating point artefact)
warnings.filterwarnings(
    "ignore",
    message=r"std\(\): degrees of freedom is <= 0",
    category=UserWarning,
)

# PyTorch legacy quantization API deprecation (not used by this project)
warnings.filterwarnings(
    "ignore",
    message="torch.quantize_per_tensor",
    category=UserWarning,
)

# triton missing — flop counting won't work, irrelevant for inference
warnings.filterwarnings(
    "ignore",
    message="triton not found",
)

# Pyannote TF32 numerical stability notice on NVIDIA Ampere/Ada GPUs
warnings.filterwarnings(
    "ignore",
    message=".*TensorFloat-32 \\(TF32\\) has been disabled.*",
    category=UserWarning,
)

# LangGraph / LangChain allowed_objects pending deprecation warning
try:
    import langchain_core._api.deprecation as _lc_dep
    # Prevent LangChain from forcing its warnings back to 'default' on import
    _lc_dep.surface_langchain_deprecation_warnings = lambda: None
    warnings.filterwarnings("ignore", category=_lc_dep.LangChainPendingDeprecationWarning)
    warnings.filterwarnings("ignore", category=_lc_dep.LangChainDeprecationWarning)
except ImportError:
    pass

warnings.filterwarnings("ignore", message=".*allowed_objects.*")



