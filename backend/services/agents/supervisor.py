"""
backend/services/agents/supervisor.py

Phase 4 — Supervisor Agent (LangGraph node).

Responsibilities
----------------
1. Classify the user query / trigger intent.
2. Decide which specialist agent(s) to invoke.
3. Implement retry logic (MAX_RETRIES = 2) on JSON parse failure.
4. Write SupervisorOutput → state["supervisor_output"].
5. On retry exhaustion write an AgentError and route to a safe default.

Testable in isolation:
    from backend.services.agents.supervisor import supervisor_node
    new_state = supervisor_node(state)
"""

from __future__ import annotations

import json
import logging
from typing import Any, Dict

from langchain_core.messages import HumanMessage, SystemMessage

from backend.services.agents.llm import get_supervisor_llm
from backend.services.agents.prompts.supervisor import SUPERVISOR_SYSTEM_PROMPT
from backend.services.agents.schemas import (
    AgentCapability,
    AgentError,
    SupervisorOutput,
)
from backend.services.agents.state import MeetingAgentState

logger = logging.getLogger(__name__)

MAX_RETRIES = 2
_FALLBACK_OUTPUT = SupervisorOutput(
    intent      = "unknown",
    capabilities= [AgentCapability.SUMMARIZER],
    parallel    = True,
    reasoning   = "Supervisor failed after retries — defaulting to summarizer.",
)


def supervisor_node(state: MeetingAgentState) -> Dict[str, Any]:
    """
    LangGraph node: classify intent and populate supervisor_output.

    Always returns a dict with at least "supervisor_output" set.
    Never raises — errors are captured in state["errors"].

    The supervisor does NOT need the transcript — it only classifies the
    user query.  Sending the full transcript here would blow through the
    8,000-TPM on-demand limit of the openai/gpt-oss-120b model on Groq.
    """
    query    = state.get("user_query") or "Provide a full meeting analysis."
    retries  = state.get("retry_counts", {}).get("supervisor", MAX_RETRIES)
    errors   = list(state.get("errors", []))
    llm      = get_supervisor_llm()

    # Supervisor only needs the user query — no transcript context required.
    # Sending the transcript here costs ~8k tokens just for classification,
    # which exceeds the free-tier TPM limit before any agent even runs.
    messages = [
        SystemMessage(content=SUPERVISOR_SYSTEM_PROMPT),
        HumanMessage(content=f"User request: {query}"),
    ]

    for attempt in range(MAX_RETRIES + 1):
        try:
            response = llm.invoke(messages)
            raw      = response.content.strip()

            # Strip markdown fences if present
            if raw.startswith("```"):
                raw = raw.split("```")[1]
                if raw.startswith("json"):
                    raw = raw[4:]
                raw = raw.strip()

            data   = json.loads(raw)
            output = SupervisorOutput(**data)

            # Filter to only capabilities that were requested (if explicit)
            requested = state.get("requested_caps", [])
            if requested:
                output.capabilities = [
                    c for c in output.capabilities if c in requested
                ] or [AgentCapability.SUMMARIZER]

            logger.info(
                "Supervisor: intent=%s  caps=%s  attempt=%d",
                output.intent, output.capabilities, attempt + 1,
            )
            return {
                "supervisor_output": output,
                "retry_counts": {**state.get("retry_counts", {}), "supervisor": MAX_RETRIES - attempt},
                "errors": errors,
            }

        except (json.JSONDecodeError, ValueError, TypeError) as exc:
            logger.warning("Supervisor parse error (attempt %d): %s", attempt + 1, exc)
            if attempt < MAX_RETRIES:
                # Add explicit repair instruction and retry
                messages.append(
                    HumanMessage(
                        content=(
                            "Your previous response was not valid JSON. "
                            "Return ONLY the JSON object with no prose or markdown."
                        )
                    )
                )
            else:
                errors.append(
                    AgentError(
                        agent   = "supervisor",
                        message = f"Failed to parse after {MAX_RETRIES + 1} attempts: {exc}",
                        retries = MAX_RETRIES,
                    )
                )

    return {
        "supervisor_output": _FALLBACK_OUTPUT,
        "retry_counts": {**state.get("retry_counts", {}), "supervisor": 0},
        "errors": errors,
    }
