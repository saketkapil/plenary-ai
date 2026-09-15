"""
backend/services/agents/streaming.py

Phase 5.6 — Streaming Chat (token-level, async generator).

Exposes a single async generator function, stream_chat(), that streams
a QA answer from Groq's streaming API token by token, then emits citation
events, and finally a "done" event.

This is NOT an API endpoint — it is a function-level generator that the
backend engineer wires into his transport layer (SSE or WebSocket).

Usage
-----
    from backend.services.agents.streaming import stream_chat, StreamChunk

    async for chunk in stream_chat(
        meeting_id    = 42,
        user_query    = "What did we decide about the auth service?",
        session_id    = "sess_abc",
        chunks        = transcript_chunks,      # List[ChunkContext]
        chat_history  = history,               # List[BaseMessage]
    ):
        # chunk.type  : "token" | "citation" | "done" | "error"
        # chunk.content: the token string, citation JSON, or "" for done
        # chunk.metadata: extra info (citations list on "done", None otherwise)
        print(chunk)

Chunk format
------------
    StreamChunk(type="token",    content="The team decided", metadata=None)
    StreamChunk(type="token",    content=" to postpone",     metadata=None)
    StreamChunk(type="citation", content="",
                metadata={"chunk_id":3,"speaker":"Alice","start_time":92.0})
    StreamChunk(type="done",     content="",
                metadata={"citations": [...], "used_expansion": False})
    StreamChunk(type="error",    content="Error message",    metadata=None)

Transport contract
------------------
- The backend engineer can wrap this in SSE (data: <json>\n\n) or
  WebSocket (ws.send(json.dumps(chunk.as_dict()))) without knowing the
  chunk structure — they consume whatever the generator yields.
- Once "done" is yielded, the generator is exhausted.
- On any unrecoverable error, an "error" chunk is yielded followed by
  StopAsyncIteration.

Streaming design notes
----------------------
- We call ChatGroq.astream() directly (LangChain async streaming).
  Groq returns server-sent chunks; LangChain wraps them as AIMessageChunk.
- Citations are not streamed token-by-token (they are structured data).
  Instead we parse the full response text after streaming completes,
  extract citations using the existing QA citation parser, then yield
  them as discrete "citation" events before "done".
- For citation extraction we re-use the existing qa._build_messages() and
  _enrich_citations() helpers rather than re-implementing them.
- Conversation memory: if session_id is provided, the exchange is saved to
  Tier 1 conversation memory using the module-level agent_memory singleton.

Groq streaming notes
--------------------
- LangChain's ChatGroq supports astream() natively.
- JSON mode cannot be used with streaming (Groq limitation).
  So for streaming we use a lightly-structured plain-text response and
  extract citations in a post-processing pass.
- We stream with temp=0.1 for determinism (same as non-streaming QA).
"""

from __future__ import annotations

import json
import logging
import re
from dataclasses import asdict, dataclass, field
from typing import AsyncGenerator, Dict, List, Optional, Any

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage

from backend.services.agents._base import build_transcript_context
from backend.services.agents.llm import get_llm
from backend.services.agents.memory import agent_memory
from backend.services.agents.prompts.qa import QA_SYSTEM_PROMPT
from backend.services.agents.schemas import Citation
from backend.services.agents.state import ChunkContext

logger = logging.getLogger(__name__)

from backend.config import settings

_STREAMING_TEMP = 0.1
_STREAMING_MODEL = getattr(settings, "GROQ_MODEL", "openai/gpt-oss-120b")


# ---------------------------------------------------------------------------
# Chunk dataclass (the public contract for the transport layer)
# ---------------------------------------------------------------------------

@dataclass
class StreamChunk:
    """
    A single streaming unit yielded by stream_chat().

    Attributes
    ----------
    type : str
        "token"    — a partial answer token (content is the token text)
        "citation" — a citation event (metadata holds the Citation dict)
        "done"     — stream complete (metadata holds final summary)
        "error"    — unrecoverable error (content holds the message)
    content : str
        Token text for "token", "" for others.
    metadata : dict | None
        For "citation": the Citation fields as a dict.
        For "done": {"full_answer": str, "citations": list[dict],
                     "used_expansion": bool, "token_count": int}
        None for "token" and "error".
    """
    type:     str
    content:  str             = ""
    metadata: Optional[Dict[str, Any]] = field(default=None)

    def as_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

async def stream_chat(
    meeting_id:   int,
    user_query:   str,
    chunks:       Optional[List[ChunkContext]] = None,
    chat_history: Optional[List[BaseMessage]]  = None,
    session_id:   Optional[str]                = None,
    cross_meeting_context: Optional[str]       = None,
) -> AsyncGenerator[StreamChunk, None]:
    """
    Async generator that streams a QA answer from Groq token by token.

    Parameters
    ----------
    meeting_id : int
        DB primary key of the meeting (used for memory saves).
    user_query : str
        The user's question.
    chunks : list of ChunkContext, optional
        Pre-loaded transcript chunks. If None, answer is based on chat
        history only (context-free mode, not recommended).
    chat_history : list of BaseMessage, optional
        Prior conversation turns for multi-turn continuity.
    session_id : str, optional
        When provided, saves the new turn to Tier 1 conversation memory.
    cross_meeting_context : str, optional
        Phase 5.7 — injected cross-meeting context string from Tier 3
        memory. When present, prepended to the meeting context in the
        system prompt so the model can reference past meetings.

    Yields
    ------
    StreamChunk
        type="token"    while the answer is streaming
        type="citation" for each extracted citation (after streaming)
        type="done"     once complete, with full metadata
        type="error"    on failure (then generator is exhausted)
    """
    query = user_query.strip()
    if not query:
        yield StreamChunk(type="error", content="Empty query.")
        return

    chunks_list = chunks or []
    history     = list(chat_history or [])

    # ── Build transcript context ─────────────────────────────────────
    if chunks_list:
        context = build_transcript_context(chunks_list, max_chars=6_000)
    else:
        context = "(No transcript context available.)"

    # ── Build messages ────────────────────────────────────────────────
    # For streaming we use a plain-text system prompt that asks the model
    # to embed citations inline as [CITE:chunk_id] markers.
    system_content = _build_streaming_system_prompt(cross_meeting_context)
    messages = _build_streaming_messages(
        system_content = system_content,
        context        = context,
        query          = query,
        history        = history,
    )

    # ── Stream from Groq ──────────────────────────────────────────────
    # JSON mode cannot be used with streaming — use raw text + post-parse
    llm = get_llm(model=_STREAMING_MODEL, temp=_STREAMING_TEMP, json_mode=False)

    full_answer_parts: List[str] = []
    token_count = 0

    try:
        async for llm_chunk in llm.astream(messages):
            token = getattr(llm_chunk, "content", "") or ""
            if token:
                full_answer_parts.append(token)
                token_count += 1
                yield StreamChunk(type="token", content=token)

    except Exception as exc:
        logger.error("stream_chat: Groq streaming error: %s", exc)
        yield StreamChunk(type="error", content=str(exc))
        return

    # ── Post-processing: extract citations ────────────────────────────
    full_answer = "".join(full_answer_parts).strip()
    citations   = _extract_citations(full_answer, chunks_list)

    # Yield each citation as a discrete event
    for cit in citations:
        yield StreamChunk(
            type     = "citation",
            content  = "",
            metadata = cit.model_dump(),
        )

    # ── Save to conversation memory ───────────────────────────────────
    if session_id:
        new_history = list(history) + [
            HumanMessage(content=query),
            AIMessage(content=full_answer),
        ]
        agent_memory.save_conversation(meeting_id, session_id, new_history)

    # ── Done ──────────────────────────────────────────────────────────
    yield StreamChunk(
        type    = "done",
        content = "",
        metadata = {
            "full_answer":     full_answer,
            "citations":       [c.model_dump() for c in citations],
            "used_expansion":  False,
            "token_count":     token_count,
        },
    )


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _build_streaming_system_prompt(
    cross_meeting_context: Optional[str] = None,
) -> str:
    """
    Build the system prompt for streaming mode.

    We cannot use JSON mode with streaming, so instead we instruct the model
    to embed citation markers inline: [CITE:chunk_id] after any claim that
    comes from a specific chunk. We then strip these in post-processing and
    reconstruct Citation objects.
    """
    base = QA_SYSTEM_PROMPT

    citation_instruction = (
        "\n\n## Streaming citation format\n"
        "After each claim that comes from a specific transcript chunk, "
        "embed an inline citation marker: [CITE:N] where N is the chunk_id.\n"
        "Example: 'The team decided to ship on Friday [CITE:5].'\n"
        "If you are not citing a specific chunk, do not add a marker.\n"
        "Do NOT return JSON — respond in plain prose with inline [CITE:N] markers."
    )

    if cross_meeting_context and cross_meeting_context.strip():
        cross_ctx_section = (
            f"\n\n## Cross-meeting context (prior meetings)\n"
            f"{cross_meeting_context}\n"
            "Use this context when the question references past meetings."
        )
        return base + citation_instruction + cross_ctx_section

    return base + citation_instruction


def _build_streaming_messages(
    system_content: str,
    context:        str,
    query:          str,
    history:        List[BaseMessage],
) -> List[BaseMessage]:
    """Build the message list with conversation history and meeting context."""
    msgs: List[BaseMessage] = [SystemMessage(content=system_content)]

    # Prior turns (cap at 10 to avoid overflow)
    for msg in history[-10:]:
        msgs.append(msg)

    msgs.append(
        HumanMessage(
            content=(
                f"MEETING CONTEXT:\n{context}\n\n"
                f"QUESTION: {query}"
            )
        )
    )
    return msgs


# Regex to find inline citation markers [CITE:N]
_CITE_RE = re.compile(r"\[CITE:(\d+)\]")


def _extract_citations(
    answer_text: str,
    chunks:      List[ChunkContext],
) -> List[Citation]:
    """
    Parse [CITE:N] markers from the streamed answer text and return
    Citation objects with chunk metadata back-filled from the chunk list.
    """
    chunk_index: Dict[int, ChunkContext] = {
        c.get("chunk_id"): c
        for c in chunks
        if c.get("chunk_id") is not None
    }

    seen: set = set()
    citations: List[Citation] = []

    for match in _CITE_RE.finditer(answer_text):
        chunk_id = int(match.group(1))
        if chunk_id in seen:
            continue
        seen.add(chunk_id)

        chunk = chunk_index.get(chunk_id)
        if chunk:
            # Extract a short excerpt around the citation marker
            pos     = match.start()
            excerpt = answer_text[max(0, pos - 80): pos].strip()
            excerpt = excerpt[-120:] if len(excerpt) > 120 else excerpt

            citations.append(
                Citation(
                    chunk_id   = chunk_id,
                    start_time = chunk.get("start_time"),
                    end_time   = chunk.get("end_time"),
                    speaker    = chunk.get("speaker"),
                    excerpt    = excerpt or None,
                    score      = chunk.get("score"),
                )
            )
        else:
            # LLM cited a chunk_id not in our index — still emit citation
            # but with minimal data so frontend can gracefully handle it
            citations.append(Citation(chunk_id=chunk_id))

    return citations
