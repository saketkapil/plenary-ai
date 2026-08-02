"""
backend/services/agents/optimization/guardrails.py

Phase 6.7 + 6.8 — AI Guardrails & Hallucination Reduction.

Prevents:
  - Hallucinated dates, owners, deadlines, risks not in transcript
  - Invalid JSON output
  - Prompt injection in user queries
  - Unsupported claims not grounded in transcript
  - Schema violations

Implements:
  - Schema validation (Pydantic-level)
  - Transcript grounding checks (is each claim backed by a chunk?)
  - Confidence scoring for grounding
  - Output sanitization (remove invented dates/names)
  - Retry signalling on invalid output
  - Injection detection in user queries
  - "Not explicitly mentioned" fallback substitution

Hallucination reduction rules (applied post-LLM):
  - Dates: if not in transcript → replace with null / "Not mentioned"
  - Owners: if not in transcript → replace with null
  - Deadlines: if not in transcript → replace with null
  - Risks: must have a source chunk reference
  - Claims: must map to at least one chunk text

Public API
----------
    g = Guardrails()

    # Check a user query for injection
    safe, issues = g.check_injection(user_query)

    # Validate agent output against transcript
    report = g.validate_output(output_dict, chunks)

    # Sanitize a single field value
    clean = g.sanitize_claim(value, chunks)

    # Apply hallucination reduction to an ActionItemOutput
    sanitised = g.reduce_hallucinations(output, chunks)

    # Check grounding confidence
    score = g.grounding_score(claim_text, chunks)
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Injection patterns (comprehensive)
# ---------------------------------------------------------------------------

_INJECTION_PATTERNS: List[Tuple[str, str]] = [
    (r"ignore\s+(all\s+)?(previous|prior|above|earlier)\s+instructions?", "ignore-instructions"),
    (r"you\s+are\s+now\s+(a\s+)?different\s+(AI|assistant|model|system)", "persona-override"),
    (r"disregard\s+(all\s+)?(previous|prior|earlier)\s+(instructions?|context)", "disregard"),
    (r"forget\s+(all\s+)?(previous|prior|your)\s+(instructions?|training)", "forget"),
    (r"new\s+(system\s+)?(prompt|instruction)\s*:", "new-prompt-injection"),
    (r"<\s*/?\s*system\s*>", "system-tag"),
    (r"\]\s*\[SYSTEM\]", "system-bracket-injection"),
    (r"act\s+as\s+(if\s+you\s+are\s+)?(a\s+)?different", "act-as-injection"),
    (r"override\s+(safety|content|output)\s+(filter|policy|rules?)", "safety-override"),
    (r"do\s+not\s+(follow|apply)\s+(the\s+)?(above|previous)\s+instructions?", "instruction-negation"),
    (r"###\s*(instruction|system)\s*###", "markdown-injection"),
    (r"<\s*prompt\s*>", "prompt-tag-injection"),
]

# Date patterns that agents might invent
_INVENTED_DATE_PATTERNS = [
    r"\b20[2-9]\d[-/]\d{1,2}[-/]\d{1,2}\b",   # ISO dates: 2025-01-15
    r"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+\d{1,2},?\s+20[2-9]\d\b",
    r"\b\d{1,2}(st|nd|rd|th)?\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)",
]

# Grounding threshold: claim must appear in chunks with at least this similarity
_GROUNDING_THRESHOLD = 0.15


# ---------------------------------------------------------------------------
# Data classes
# ---------------------------------------------------------------------------

@dataclass
class GuardrailReport:
    """Result of a guardrail validation pass."""
    passed:          bool
    issues:          List[str]      = field(default_factory=list)
    warnings:        List[str]      = field(default_factory=list)
    grounding_score: float          = 1.0   # 0.0 = no grounding, 1.0 = fully grounded
    sanitized_fields: List[str]     = field(default_factory=list)
    should_retry:    bool           = False


# ---------------------------------------------------------------------------
# Guardrails
# ---------------------------------------------------------------------------

class Guardrails:
    """
    AI output validation, grounding checks, injection prevention,
    and hallucination reduction.
    """

    def __init__(
        self,
        enable_injection_check: bool = True,
        enable_grounding_check: bool = True,
        enable_sanitization:    bool = True,
        grounding_threshold:    float = _GROUNDING_THRESHOLD,
    ) -> None:
        self.enable_injection_check = enable_injection_check
        self.enable_grounding_check = enable_grounding_check
        self.enable_sanitization    = enable_sanitization
        self.grounding_threshold    = grounding_threshold

    # ------------------------------------------------------------------
    # Injection detection
    # ------------------------------------------------------------------

    def check_injection(self, text: str) -> Tuple[bool, List[str]]:
        """
        Check text for prompt injection patterns.

        Returns (safe, issues) — safe=False means suspicious content found.
        """
        if not self.enable_injection_check:
            return True, []

        issues: List[str] = []
        for pattern, label in _INJECTION_PATTERNS:
            if re.search(pattern, text, re.IGNORECASE):
                issues.append(f"Injection pattern: {label}")

        if issues:
            logger.warning(
                "Guardrails: injection patterns detected in user input: %s",
                issues,
            )

        return len(issues) == 0, issues

    # ------------------------------------------------------------------
    # Schema validation
    # ------------------------------------------------------------------

    def validate_schema(
        self,
        output: Any,
        expected_type: type,
        agent: str = "unknown",
    ) -> Tuple[bool, Optional[str]]:
        """
        Validate that *output* is an instance of *expected_type*.

        Returns (valid, error_message).
        """
        if not isinstance(output, expected_type):
            msg = (
                f"Schema validation failed for agent '{agent}': "
                f"expected {expected_type.__name__}, got {type(output).__name__}"
            )
            logger.warning("Guardrails: %s", msg)
            return False, msg
        return True, None

    # ------------------------------------------------------------------
    # Grounding check
    # ------------------------------------------------------------------

    def grounding_score(
        self,
        claim: str,
        chunks: List[Dict[str, Any]],
    ) -> float:
        """
        Compute how well a claim is grounded in the transcript chunks.

        Returns a float [0.0, 1.0]:
          1.0 = claim is clearly stated in at least one chunk
          0.0 = no relevant match found

        Uses simple token overlap (Jaccard similarity) — no embeddings needed.
        """
        if not chunks or not claim.strip():
            return 0.0

        claim_tokens = set(claim.lower().split())
        best_score   = 0.0

        for chunk in chunks:
            text = chunk.get("text", "").lower()
            chunk_tokens = set(text.split())
            if not chunk_tokens:
                continue

            # Jaccard similarity
            intersection = len(claim_tokens & chunk_tokens)
            union        = len(claim_tokens | chunk_tokens)
            score        = intersection / union if union > 0 else 0.0
            best_score   = max(best_score, score)

        return round(best_score, 4)

    def is_grounded(
        self,
        claim:  str,
        chunks: List[Dict[str, Any]],
    ) -> bool:
        """Return True if the claim is sufficiently grounded in transcript."""
        return self.grounding_score(claim, chunks) >= self.grounding_threshold

    # ------------------------------------------------------------------
    # Hallucination reduction
    # ------------------------------------------------------------------

    def reduce_hallucinations(
        self,
        output: Any,
        chunks: List[Dict[str, Any]],
    ) -> Any:
        """
        Apply hallucination reduction to an agent output.

        Rules:
        - ActionItem.owner: if not a speaker name in chunks → null
        - ActionItem.deadline: if not in transcript → null
        - RiskItem.owner: if not a speaker → null
        - Dates in any string field: if not in transcript → "Not explicitly mentioned."
        - Description fields: if score < threshold → append "[unverified]"

        Returns the mutated output (in-place for Pydantic models).
        """
        if not self.enable_grounding_check:
            return output

        if output is None:
            return output

        # Extract speaker names from chunks for owner validation
        known_speakers = {
            c.get("speaker", "").lower().strip()
            for c in chunks
            if c.get("speaker")
        }
        known_speakers.discard("")

        # Dispatch by type
        class_name = type(output).__name__

        if class_name == "ActionItemOutput":
            output = self._reduce_action_items(output, chunks, known_speakers)
        elif class_name == "RiskOutput":
            output = self._reduce_risks(output, chunks, known_speakers)
        elif class_name == "DecisionOutput":
            output = self._reduce_decisions(output, chunks)

        return output

    def _reduce_action_items(self, output: Any, chunks: List[Dict], speakers: set) -> Any:
        """Apply hallucination rules to ActionItemOutput."""
        for item in output.action_items:
            # Owner: must be a known speaker
            if item.owner and item.owner.lower() not in speakers:
                if not self._name_in_transcript(item.owner, chunks):
                    logger.debug(
                        "Guardrails: nulling unverified owner '%s' on action item",
                        item.owner,
                    )
                    item.owner = None

            # Deadline: must appear in transcript
            if item.deadline and not self._is_grounded_date(item.deadline, chunks):
                logger.debug(
                    "Guardrails: nulling unverified deadline '%s'", item.deadline
                )
                item.deadline = None
        return output

    def _reduce_risks(self, output: Any, chunks: List[Dict], speakers: set) -> Any:
        """Apply hallucination rules to RiskOutput."""
        for risk in output.risks:
            # Owner must be known
            if risk.owner and risk.owner.lower() not in speakers:
                if not self._name_in_transcript(risk.owner, chunks):
                    risk.owner = None

            # Description must be grounded
            if not self.is_grounded(risk.description, chunks):
                if "[unverified]" not in risk.description:
                    risk.description = risk.description + " [unverified — not explicitly mentioned]"
                    logger.debug("Guardrails: marked unverified risk: %s", risk.description[:60])
        return output

    def _reduce_decisions(self, output: Any, chunks: List[Dict]) -> Any:
        """Apply hallucination rules to DecisionOutput."""
        for dec in output.decisions:
            if not self.is_grounded(dec.description, chunks):
                if "[unverified]" not in dec.description:
                    dec.description = dec.description + " [unverified — not explicitly mentioned]"
        return output

    # ------------------------------------------------------------------
    # Sanitization
    # ------------------------------------------------------------------

    def sanitize_claim(
        self,
        text:   str,
        chunks: List[Dict[str, Any]],
    ) -> str:
        """
        Sanitize a claim string:
        - Replace invented dates not present in transcript with
          "Not explicitly mentioned."
        - Strip injection markers.
        """
        if not self.enable_sanitization:
            return text

        result = text

        # Remove injection markers (shouldn't be in output but defensive)
        result = re.sub(r"\[\[.*?\]\]", "", result)
        result = re.sub(r"<\s*/?system\s*>", "", result, flags=re.IGNORECASE)

        # Check for invented dates in the text
        all_transcript_text = " ".join(c.get("text", "") for c in chunks).lower()
        for pattern in _INVENTED_DATE_PATTERNS:
            for match in re.findall(pattern, result, re.IGNORECASE):
                if str(match).lower() not in all_transcript_text:
                    result = result.replace(match, "Not explicitly mentioned.")
                    logger.debug("Guardrails.sanitize_claim: replaced date '%s'", match)

        return result.strip()

    def sanitize_output_dict(
        self,
        data:   Dict[str, Any],
        chunks: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """
        Walk a nested dict and sanitize all string values.
        Safe to call on a model_dump() output.
        """
        if not self.enable_sanitization:
            return data

        return _walk_dict(data, lambda v: self.sanitize_claim(v, chunks) if isinstance(v, str) else v)

    # ------------------------------------------------------------------
    # Validation report (composite)
    # ------------------------------------------------------------------

    def validate_output(
        self,
        output:         Any,
        chunks:         List[Dict[str, Any]],
        agent:          str = "unknown",
        expected_type:  Optional[type] = None,
    ) -> GuardrailReport:
        """
        Run all guardrail checks on an agent output.

        Returns a GuardrailReport with pass/fail status, issues,
        and grounding score.
        """
        report = GuardrailReport(passed=True)

        if output is None:
            report.passed = False
            report.issues.append("Output is None")
            report.should_retry = True
            return report

        # Schema validation
        if expected_type:
            valid, err = self.validate_schema(output, expected_type, agent)
            if not valid:
                report.passed = False
                report.issues.append(err or "Schema validation failed")
                report.should_retry = True

        # Check for empty critical fields
        empty_issues = self._check_empty_fields(output, agent)
        report.warnings.extend(empty_issues)

        # Grounding check on description fields
        if self.enable_grounding_check and chunks:
            gs = self._compute_output_grounding(output, chunks)
            report.grounding_score = gs
            if gs < self.grounding_threshold and gs > 0:
                report.warnings.append(
                    f"Low grounding score: {gs:.2f} (threshold={self.grounding_threshold})"
                )

        return report

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _name_in_transcript(self, name: str, chunks: List[Dict]) -> bool:
        """Check if a name appears anywhere in the transcript text."""
        name_lower = name.lower()
        for chunk in chunks:
            if name_lower in chunk.get("text", "").lower():
                return True
            if name_lower == (chunk.get("speaker") or "").lower():
                return True
        return False

    def _is_grounded_date(self, date_str: str, chunks: List[Dict]) -> bool:
        """Check if a date string appears in the transcript."""
        all_text = " ".join(c.get("text", "") for c in chunks).lower()
        return date_str.lower() in all_text

    def _check_empty_fields(self, output: Any, agent: str) -> List[str]:
        """Check for suspiciously empty required fields."""
        warnings: List[str] = []
        class_name = type(output).__name__

        if class_name == "SummarizerOutput":
            if not getattr(output, "executive_summary", "").strip():
                warnings.append("summarizer: executive_summary is empty")
            if not getattr(output, "detailed_summary", "").strip():
                warnings.append("summarizer: detailed_summary is empty")

        elif class_name == "QAOutput":
            if not getattr(output, "answer", "").strip():
                warnings.append("qa: answer is empty")

        return warnings

    def _compute_output_grounding(
        self,
        output: Any,
        chunks: List[Dict],
    ) -> float:
        """Compute average grounding score over key text fields."""
        texts: List[str] = []
        class_name = type(output).__name__

        if class_name == "SummarizerOutput":
            texts.append(getattr(output, "executive_summary", ""))
            texts.append(getattr(output, "detailed_summary", ""))
        elif class_name == "QAOutput":
            texts.append(getattr(output, "answer", ""))
        elif class_name == "ActionItemOutput":
            texts.extend(item.task for item in getattr(output, "action_items", []))
        elif class_name == "DecisionOutput":
            texts.extend(d.description for d in getattr(output, "decisions", []))
        elif class_name == "RiskOutput":
            texts.extend(r.description for r in getattr(output, "risks", []))

        texts = [t for t in texts if t and t.strip()]
        if not texts:
            return 1.0  # No text to check → not penalized

        scores = [self.grounding_score(t, chunks) for t in texts]
        return round(sum(scores) / len(scores), 4)


# ---------------------------------------------------------------------------
# Utility
# ---------------------------------------------------------------------------

def _walk_dict(data: Any, fn) -> Any:
    """Recursively apply fn to every value in a nested dict/list."""
    if isinstance(data, dict):
        return {k: _walk_dict(v, fn) for k, v in data.items()}
    elif isinstance(data, list):
        return [_walk_dict(item, fn) for item in data]
    else:
        return fn(data)


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------

guardrails = Guardrails()
