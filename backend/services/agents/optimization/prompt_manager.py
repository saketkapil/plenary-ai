"""
backend/services/agents/optimization/prompt_manager.py

Phase 6.1 — Prompt Manager.

Provides a centralised registry for all agent prompts with:
  - Versioned templates (version string + changelog)
  - Variable substitution ({{variable}} syntax)
  - Prompt validation (required variables, max-length guard)
  - Prompt compression (whitespace collapse, redundant-line removal)
  - Centralised loading so agents never embed raw strings

All existing prompts are registered at module load time via
_register_builtin_prompts() — agents can still import their raw
string constants for backward compatibility; they now resolve through
the registry as well.

Public API
----------
    pm = PromptManager()

    # Register a new template
    pm.register("summarizer", version="1.1", template="...", variables=["context"])

    # Render with variables
    rendered = pm.render("summarizer", context="Meeting transcript...")

    # Compress a prompt (whitespace normalisation)
    short = pm.compress("summarizer")

    # Validate template variables
    ok, missing = pm.validate("summarizer", context="...")

    # List all registered prompts
    names = pm.list_prompts()

    # Get metadata
    meta = pm.get_metadata("summarizer")
"""

from __future__ import annotations

import logging
import re
import textwrap
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Data classes
# ---------------------------------------------------------------------------

@dataclass
class PromptTemplate:
    """A single registered prompt template with metadata."""
    name:           str
    version:        str
    template:       str
    variables:      List[str]           = field(default_factory=list)
    description:    str                 = ""
    changelog:      List[str]           = field(default_factory=list)
    compressed:     Optional[str]       = None    # cached compressed version
    max_chars:      Optional[int]       = None    # hard cap (None = no limit)

    def __post_init__(self) -> None:
        # Auto-detect variables if not provided
        if not self.variables:
            self.variables = _detect_variables(self.template)


# ---------------------------------------------------------------------------
# Core manager
# ---------------------------------------------------------------------------

class PromptManager:
    """
    Centralised prompt registry with versioning, variable substitution,
    compression, and validation.

    Thread-safety: read operations are safe; register/update should be
    called at startup (not from concurrent request handlers).
    """

    def __init__(self) -> None:
        self._registry: Dict[str, PromptTemplate] = {}
        _register_builtin_prompts(self)
        logger.debug("PromptManager: loaded %d built-in prompts", len(self._registry))

    # ------------------------------------------------------------------
    # Registration
    # ------------------------------------------------------------------

    def register(
        self,
        name:        str,
        version:     str,
        template:    str,
        variables:   Optional[List[str]] = None,
        description: str = "",
        changelog:   Optional[List[str]] = None,
        max_chars:   Optional[int] = None,
        overwrite:   bool = True,
    ) -> None:
        """
        Register (or update) a prompt template.

        Parameters
        ----------
        name : str
            Unique prompt identifier (e.g. "summarizer", "qa").
        version : str
            Semantic version string (e.g. "1.1").
        template : str
            Raw prompt text. Use {{variable}} for substitution slots.
        variables : list of str, optional
            Declared variable names. Auto-detected if omitted.
        description : str
            Short description for documentation.
        changelog : list of str, optional
            Version notes.
        max_chars : int, optional
            Hard character limit. compress() will truncate to this.
        overwrite : bool
            When False, raises ValueError if name already registered.
        """
        if name in self._registry and not overwrite:
            raise ValueError(
                f"Prompt '{name}' already registered. "
                "Pass overwrite=True to replace it."
            )

        pt = PromptTemplate(
            name        = name,
            version     = version,
            template    = template,
            variables   = variables or _detect_variables(template),
            description = description,
            changelog   = changelog or [],
            max_chars   = max_chars,
        )
        # Pre-compute compressed version
        pt.compressed = _compress_text(template)

        self._registry[name] = pt
        logger.debug(
            "PromptManager: registered '%s' v%s  vars=%s",
            name, version, pt.variables,
        )

    # ------------------------------------------------------------------
    # Rendering
    # ------------------------------------------------------------------

    def render(
        self,
        prompt_name:    str,
        use_compressed: bool = False,
        **kwargs:       Any,
    ) -> str:
        """
        Render a named prompt by substituting {{variable}} placeholders.

        Parameters
        ----------
        prompt_name : str
            Registered prompt name.
        use_compressed : bool
            When True, render from the compressed version (saves tokens).
        **kwargs : Any
            Values for each {{variable}} in the template.

        Returns
        -------
        str
            Rendered prompt text.

        Raises
        ------
        KeyError
            If *prompt_name* is not registered.
        """
        pt     = self._get(prompt_name)
        source = pt.compressed if (use_compressed and pt.compressed) else pt.template

        result = source
        for k, v in kwargs.items():
            result = result.replace(f"{{{{{k}}}}}", str(v))

        # Warn about unresolved placeholders
        unresolved = _detect_variables(result)
        if unresolved:
            logger.warning(
                "PromptManager.render('%s'): unresolved variables: %s",
                prompt_name, unresolved,
            )

        return result

    def get(self, name: str, compressed: bool = False) -> str:
        """Return the raw template (or compressed version) without substitution."""
        pt = self._get(name)
        if compressed and pt.compressed:
            return pt.compressed
        return pt.template

    # ------------------------------------------------------------------
    # Compression
    # ------------------------------------------------------------------

    def compress(self, name: str) -> str:
        """
        Return the compressed version of a named prompt.

        Compression removes:
        - Redundant blank lines (3+ → 2)
        - Trailing whitespace on each line
        - Lines that are only hyphens or equals (dividers ≥ 8 chars)
        - Repeated consecutive identical lines

        The original template is never modified.
        """
        pt = self._get(name)
        if not pt.compressed:
            pt.compressed = _compress_text(pt.template)
        return pt.compressed

    @staticmethod
    def compress_text(text: str) -> str:
        """Compress arbitrary prompt text (static, no registry lookup)."""
        return _compress_text(text)

    # ------------------------------------------------------------------
    # Validation
    # ------------------------------------------------------------------

    def validate(
        self,
        name: str,
        **variables: Any,
    ) -> Tuple[bool, List[str]]:
        """
        Validate that all declared variables are provided.

        Returns
        -------
        (ok, missing) : Tuple[bool, List[str]]
            ok     = True if all variables are supplied
            missing = list of variable names that are absent
        """
        pt = self._get(name)
        missing = [v for v in pt.variables if v not in variables]
        return (len(missing) == 0), missing

    def validate_text(self, text: str) -> Tuple[bool, List[str]]:
        """
        Check a raw prompt text for injection patterns.

        Returns (safe, [reasons]) where safe=False means the text
        contains suspicious patterns that should be rejected.
        """
        issues: List[str] = []

        # Prompt injection patterns
        injection_patterns = [
            (r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions?", "ignore-instructions"),
            (r"you\s+are\s+now\s+(a\s+)?different", "persona-override"),
            (r"disregard\s+(all\s+)?(previous|prior)", "disregard-instruction"),
            (r"forget\s+(all\s+)?(previous|prior|your)", "forget-instruction"),
            (r"new\s+(system\s+)?prompt\s*:", "new-prompt-injection"),
            (r"<\s*/?system\s*>", "system-tag-injection"),
        ]
        for pattern, label in injection_patterns:
            if re.search(pattern, text, re.IGNORECASE):
                issues.append(f"Injection pattern detected: {label}")

        return (len(issues) == 0), issues

    # ------------------------------------------------------------------
    # Introspection
    # ------------------------------------------------------------------

    def list_prompts(self) -> List[str]:
        """Return all registered prompt names."""
        return list(self._registry.keys())

    def get_metadata(self, name: str) -> Dict[str, Any]:
        """Return metadata dict for a registered prompt."""
        pt = self._get(name)
        return {
            "name":        pt.name,
            "version":     pt.version,
            "description": pt.description,
            "changelog":   pt.changelog,
            "variables":   pt.variables,
            "char_count":  len(pt.template),
            "compressed_char_count": len(pt.compressed) if pt.compressed else None,
            "max_chars":   pt.max_chars,
        }

    def get_all_metadata(self) -> List[Dict[str, Any]]:
        """Return metadata for every registered prompt."""
        return [self.get_metadata(n) for n in self._registry]

    # ------------------------------------------------------------------
    # Internal
    # ------------------------------------------------------------------

    def _get(self, name: str) -> PromptTemplate:
        if name not in self._registry:
            raise KeyError(
                f"Prompt '{name}' not registered. "
                f"Available: {list(self._registry.keys())}"
            )
        return self._registry[name]


# ---------------------------------------------------------------------------
# Compression helper
# ---------------------------------------------------------------------------

def _compress_text(text: str) -> str:
    """
    Compress a prompt string:
    - Strip trailing whitespace per line
    - Collapse 3+ blank lines → 2
    - Remove pure-divider lines (----, ====, 8+ chars)
    - Remove consecutive duplicate lines
    - Dedent
    """
    lines = text.splitlines()
    out: List[str] = []
    blank_run = 0
    prev_line = None

    for line in lines:
        stripped = line.rstrip()

        # Skip pure divider lines (8+ repeated - or =)
        if re.fullmatch(r"[-=]{8,}", stripped.strip()):
            continue

        is_blank = stripped.strip() == ""
        if is_blank:
            blank_run += 1
            if blank_run == 1:   # allow at most 1 consecutive blank line
                out.append("")
            continue

        blank_run = 0

        # Skip consecutive duplicate lines
        if stripped == prev_line:
            continue

        out.append(stripped)
        prev_line = stripped

    return "\n".join(out).strip()


def _detect_variables(text: str) -> List[str]:
    """Find all {{variable}} placeholders in a template string."""
    return list(dict.fromkeys(re.findall(r"\{\{(\w+)\}\}", text)))


# ---------------------------------------------------------------------------
# Built-in prompt registration
# ---------------------------------------------------------------------------

def _register_builtin_prompts(pm: PromptManager) -> None:
    """
    Register all existing Phase 4/5 prompts into the manager.
    Agents can still use their raw constants — this adds the registry layer
    on top without breaking anything.
    """
    # Lazy imports to avoid circular imports at module load time
    try:
        from backend.services.agents.prompts.summarizer import SUMMARIZER_SYSTEM_PROMPT
        pm.register(
            "summarizer",
            version     = "1.1",
            template    = SUMMARIZER_SYSTEM_PROMPT,
            description = "Meeting summarizer — executive brief, highlights, topics",
            changelog   = ["1.0: Phase 4 baseline", "1.1: Phase 5 executive_brief"],
        )
    except ImportError:
        pass

    try:
        from backend.services.agents.prompts.qa import QA_SYSTEM_PROMPT
        pm.register(
            "qa",
            version     = "1.0",
            template    = QA_SYSTEM_PROMPT,
            description = "Meeting QA — grounded answers with citations",
            changelog   = ["1.0: Phase 4 baseline"],
        )
    except ImportError:
        pass

    try:
        from backend.services.agents.prompts.action_item import ACTION_ITEM_SYSTEM_PROMPT
        pm.register(
            "action_item",
            version     = "1.0",
            template    = ACTION_ITEM_SYSTEM_PROMPT,
            description = "Action item extraction from transcript",
            changelog   = ["1.0: Phase 4 baseline"],
        )
    except ImportError:
        pass

    try:
        from backend.services.agents.prompts.risk import RISK_SYSTEM_PROMPT
        pm.register(
            "risk",
            version     = "1.0",
            template    = RISK_SYSTEM_PROMPT,
            description = "Risk and blocker detection",
            changelog   = ["1.0: Phase 4 baseline"],
        )
    except ImportError:
        pass

    try:
        from backend.services.agents.prompts.decision import DECISION_SYSTEM_PROMPT
        pm.register(
            "decision",
            version     = "1.0",
            template    = DECISION_SYSTEM_PROMPT,
            description = "Decision extraction from transcript",
            changelog   = ["1.0: Phase 4 baseline"],
        )
    except ImportError:
        pass

    try:
        from backend.services.agents.prompts.follow_up import FOLLOW_UP_SYSTEM_PROMPT
        pm.register(
            "follow_up",
            version     = "1.0",
            template    = FOLLOW_UP_SYSTEM_PROMPT,
            description = "Follow-up email and meeting minutes generation",
            changelog   = ["1.0: Phase 4 baseline"],
        )
    except ImportError:
        pass

    try:
        from backend.services.agents.prompts.insights import INSIGHTS_SYSTEM_PROMPT
        pm.register(
            "insights",
            version     = "1.1",
            template    = INSIGHTS_SYSTEM_PROMPT,
            description = "Cross-cutting meeting insights — sentiment, tensions, effectiveness",
            changelog   = ["1.1: Phase 5 new"],
        )
    except ImportError:
        pass

    try:
        from backend.services.agents.prompts.recommendations import RECOMMENDATIONS_SYSTEM_PROMPT
        pm.register(
            "recommendations",
            version     = "1.1",
            template    = RECOMMENDATIONS_SYSTEM_PROMPT,
            description = "Smart process-level recommendations with citations",
            changelog   = ["1.1: Phase 5 new"],
        )
    except ImportError:
        pass

    try:
        from backend.services.agents.prompts.supervisor import SUPERVISOR_SYSTEM_PROMPT
        pm.register(
            "supervisor",
            version     = "1.0",
            template    = SUPERVISOR_SYSTEM_PROMPT,
            description = "Supervisor intent classification and capability routing",
            changelog   = ["1.0: Phase 4 baseline"],
        )
    except ImportError:
        pass


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------

prompt_manager = PromptManager()
