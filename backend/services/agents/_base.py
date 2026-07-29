"""
backend/services/agents/_base.py

Phase 4 — Shared helpers used by every agent node.

parse_with_retry     — invoke LLM, parse JSON, retry up to MAX_RETRIES.
build_transcript_context — format chunk list into a readable string for prompts.
"""

from __future__ import annotations

import json
import logging
from typing import Any, List, Optional, Tuple, Type, TypeVar

from langchain_core.messages import BaseMessage, HumanMessage
from langchain_groq import ChatGroq  # type: ignore
from pydantic import BaseModel

from backend.services.agents.schemas import AgentError
from backend.services.agents.state import ChunkContext

logger = logging.getLogger(__name__)
MAX_RETRIES = 2

T = TypeVar("T", bound=BaseModel)


# ---------------------------------------------------------------------------
# JSON + Pydantic parse with retry
# ---------------------------------------------------------------------------

def parse_with_retry(
    llm:      ChatGroq,
    messages: List[BaseMessage],
    schema:   Type[T],
    agent:    str,
) -> Tuple[Optional[T], Optional[AgentError]]:
    """
    Invoke *llm* with *messages*, parse the response as *schema*.

    Retries up to MAX_RETRIES times on JSON / validation errors, appending
    a repair instruction each time.

    Returns (parsed_output, None) on success or (None, AgentError) on failure.
    """
    msgs = list(messages)

    for attempt in range(MAX_RETRIES + 1):
        try:
            response = llm.invoke(msgs)
            raw      = response.content.strip()

            # Strip markdown code fences if the model adds them
            if raw.startswith("```"):
                raw = raw.split("```")[1]
                if raw.startswith("json"):
                    raw = raw[4:]
                raw = raw.strip()

            data   = json.loads(raw)
            result = schema(**data)
            return result, None

        except (json.JSONDecodeError, ValueError, TypeError) as exc:
            logger.warning("[%s] parse error (attempt %d/%d): %s",
                           agent, attempt + 1, MAX_RETRIES + 1, exc)
            if attempt < MAX_RETRIES:
                msgs.append(
                    HumanMessage(
                        content=(
                            "Your previous response could not be parsed as valid JSON "
                            f"matching the required schema. Error: {exc}. "
                            "Return ONLY the JSON object — no markdown, no prose."
                        )
                    )
                )

    return None, AgentError(
        agent   = agent,
        message = f"Failed to produce valid JSON after {MAX_RETRIES + 1} attempts.",
        retries = MAX_RETRIES,
    )


# ---------------------------------------------------------------------------
# Transcript context formatter
# ---------------------------------------------------------------------------

def build_transcript_context(
    chunks:    List[ChunkContext],
    max_chars: int = 24_000,
) -> str:
    """
    Convert a list of ChunkContext dicts into a numbered, labelled string
    suitable for injection into any agent's prompt.

    Format per chunk:
        [Chunk {n} | {speaker} | {HH:MM:SS} – {HH:MM:SS}]
        {text}

    Truncates at *max_chars* with a notice to avoid exceeding context windows.
    """
    if not chunks:
        return ""

    parts: List[str] = []
    total = 0

    for i, chunk in enumerate(chunks):
        speaker = chunk.get("speaker") or "Unknown"
        start   = _fmt_time(chunk.get("start_time"))
        end     = _fmt_time(chunk.get("end_time"))
        text    = (chunk.get("text") or "").strip()
        cid     = chunk.get("chunk_id", i)

        block = f"[Chunk {cid} | {speaker} | {start} – {end}]\n{text}"
        total += len(block)

        if total > max_chars:
            parts.append(
                f"\n[...transcript truncated at {max_chars:,} chars "
                f"({len(chunks) - i} chunks omitted)...]"
            )
            break

        parts.append(block)

    return "\n\n".join(parts)


def _fmt_time(seconds: Optional[Any]) -> str:
    if seconds is None:
        return "?"
    try:
        t = int(float(seconds))
        h, m, s = t // 3600, (t % 3600) // 60, t % 60
        return f"{h:02d}:{m:02d}:{s:02d}"
    except (ValueError, TypeError):
        return "?"
