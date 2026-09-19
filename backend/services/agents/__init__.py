"""Phase 4 — Multi-agent LangGraph system for Plenary AI."""
import warnings

try:
    import langchain_core._api.deprecation as _lc_dep
    _lc_dep.surface_langchain_deprecation_warnings = lambda: None
    warnings.filterwarnings("ignore", category=_lc_dep.LangChainPendingDeprecationWarning)
    warnings.filterwarnings("ignore", category=_lc_dep.LangChainDeprecationWarning)
except ImportError:
    pass

warnings.filterwarnings("ignore", message=".*allowed_objects.*")

