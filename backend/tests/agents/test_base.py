"""
tests/agents/test_base.py

Unit tests for _base.py helpers — no LLM calls, no DB.
"""

import pytest
from unittest.mock import MagicMock, patch

from backend.services.agents._base import build_transcript_context, parse_with_retry
from backend.services.agents.schemas import SummarizerOutput
from backend.tests.agents.fixtures import SAMPLE_CHUNKS, EMPTY_CHUNKS


class TestBuildTranscriptContext:
    def test_empty_chunks(self):
        result = build_transcript_context(EMPTY_CHUNKS)
        assert result == ""

    def test_formats_speaker_and_time(self):
        result = build_transcript_context(SAMPLE_CHUNKS[:1])
        assert "Alice"      in result
        assert "Chunk 1"    in result
        assert "00:01:00"   in result   # 60 seconds

    def test_all_chunks_included(self):
        result = build_transcript_context(SAMPLE_CHUNKS)
        for chunk in SAMPLE_CHUNKS:
            assert chunk["text"][:20] in result

    def test_truncation(self):
        # 5 chunks × ~250 chars each = ~1250 chars total → exceeds max_chars=500
        big_chunks = [
            {"chunk_id": i, "text": f"chunk{i}_" + ("x" * 200),
             "speaker": "Alice", "start_time": float(i), "end_time": float(i + 1),
             "score": 1.0}
            for i in range(5)
        ]
        result = build_transcript_context(big_chunks, max_chars=500)
        assert "truncated" in result

    def test_missing_optional_fields(self):
        chunks = [{"chunk_id": 1, "text": "Hello"}]
        result = build_transcript_context(chunks)
        assert "Hello"   in result
        assert "Unknown" in result
        assert "?"       in result    # missing start/end time


class TestParseWithRetry:
    def test_success_first_attempt(self):
        mock_llm = MagicMock()
        mock_llm.invoke.return_value = MagicMock(
            content='{"schema_version":"1.0","executive_summary":"Test",'
                    '"detailed_summary":"","key_highlights":[],'
                    '"discussion_points":[],"topic_summaries":[]}'
        )
        from langchain_core.messages import SystemMessage
        result, error = parse_with_retry(
            llm      = mock_llm,
            messages = [SystemMessage(content="test")],
            schema   = SummarizerOutput,
            agent    = "test_agent",
        )
        assert error  is None
        assert result is not None
        assert result.executive_summary == "Test"
        assert mock_llm.invoke.call_count == 1

    def test_retry_on_bad_json(self):
        mock_llm = MagicMock()
        # First two calls return bad JSON, third returns valid
        valid_json = (
            '{"schema_version":"1.0","executive_summary":"Fixed",'
            '"detailed_summary":"","key_highlights":[],'
            '"discussion_points":[],"topic_summaries":[]}'
        )
        mock_llm.invoke.side_effect = [
            MagicMock(content="not json"),
            MagicMock(content="still not json"),
            MagicMock(content=valid_json),
        ]
        from langchain_core.messages import SystemMessage
        result, error = parse_with_retry(
            llm      = mock_llm,
            messages = [SystemMessage(content="test")],
            schema   = SummarizerOutput,
            agent    = "test_agent",
        )
        assert error  is None
        assert result is not None
        assert mock_llm.invoke.call_count == 3

    def test_all_retries_exhausted(self):
        mock_llm = MagicMock()
        mock_llm.invoke.return_value = MagicMock(content="invalid json always")
        from langchain_core.messages import SystemMessage
        result, error = parse_with_retry(
            llm      = mock_llm,
            messages = [SystemMessage(content="test")],
            schema   = SummarizerOutput,
            agent    = "test_agent",
        )
        assert result is None
        assert error  is not None
        assert error.agent   == "test_agent"
        assert error.retries == 2

    def test_strips_markdown_fences(self):
        mock_llm = MagicMock()
        mock_llm.invoke.return_value = MagicMock(
            content='```json\n{"schema_version":"1.0","executive_summary":"Fenced",'
                    '"detailed_summary":"","key_highlights":[],'
                    '"discussion_points":[],"topic_summaries":[]}\n```'
        )
        from langchain_core.messages import SystemMessage
        result, error = parse_with_retry(
            llm      = mock_llm,
            messages = [SystemMessage(content="test")],
            schema   = SummarizerOutput,
            agent    = "test_agent",
        )
        assert error is None
        assert result.executive_summary == "Fenced"
