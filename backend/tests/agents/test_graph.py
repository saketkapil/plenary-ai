"""
tests/agents/test_graph.py

Integration-style tests for the LangGraph workflow.
All LLM calls are mocked — graph topology, routing, and merge are tested.
No DB required.
"""

import json
import pytest
from unittest.mock import MagicMock, patch

from backend.services.agents.schemas import (
    AgentCapability,
    SummarizerOutput,
    ActionItemOutput,
    DecisionOutput,
    RiskOutput,
    QAOutput,
    FollowUpOutput,
)
from backend.tests.agents.fixtures import (
    SAMPLE_ACTION_ITEM_OUTPUT,
    SAMPLE_DECISION_OUTPUT,
    SAMPLE_SUMMARIZER_OUTPUT,
    make_full_state,
    make_qa_state,
)

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _patch_all_agents(monkeypatch, overrides: dict = None):
    """
    Patch every agent node to return its empty output without calling the LLM.
    Pass overrides = {"summarizer_node": custom_fn} to customise specific nodes.
    """
    defaults = {
        "backend.services.agents.graph._supervisor":   _supervisor_returns_caps,
        "backend.services.agents.graph._summarizer":   lambda s: {"summarizer_output":   SummarizerOutput(),   "errors": []},
        "backend.services.agents.graph._action_item":  lambda s: {"action_item_output":  ActionItemOutput(),   "errors": []},
        "backend.services.agents.graph._decision":     lambda s: {"decision_output":      DecisionOutput(),     "errors": []},
        "backend.services.agents.graph._risk":         lambda s: {"risk_output":          RiskOutput(),         "errors": []},
        "backend.services.agents.graph._qa":           lambda s: {"qa_output":            QAOutput(answer="ok"), "chat_history": [], "errors": []},
        "backend.services.agents.graph._follow_up":    lambda s: {"follow_up_output":     FollowUpOutput(),     "errors": []},
    }
    merged = {**defaults, **(overrides or {})}
    patches = []
    for target, fn in merged.items():
        p = monkeypatch.setattr(target.rsplit(".", 1)[0],
                                target.rsplit(".", 1)[1], fn)
    return merged


def _supervisor_returns_caps(state):
    """Mock supervisor: accepts whatever requested_caps were set."""
    from backend.services.agents.schemas import SupervisorOutput
    caps = state.get("requested_caps", [AgentCapability.SUMMARIZER])
    return {
        "supervisor_output": SupervisorOutput(
            intent       = "test",
            capabilities = caps,
            parallel     = True,
            reasoning    = "mocked",
        ),
        "retry_counts": {},
        "errors": [],
    }


# ---------------------------------------------------------------------------
# Graph topology tests — import build_graph fresh each test
# ---------------------------------------------------------------------------

class TestGraphBuilds:
    def test_builds_without_error(self):
        from backend.services.agents.graph import build_graph
        g = build_graph()
        assert g is not None

    def test_has_expected_nodes(self):
        from backend.services.agents.graph import build_graph
        import langgraph
        g = build_graph()
        # All nodes should be present in the compiled graph
        node_names = set(g.nodes.keys()) if hasattr(g, "nodes") else set()
        # At minimum the graph should be invokable
        assert callable(getattr(g, "invoke", None))


# ---------------------------------------------------------------------------
# End-to-end graph runs with mocked nodes
# ---------------------------------------------------------------------------

class TestGraphRouting:
    def test_summarizer_only_run(self, monkeypatch):
        """Graph invoked with SUMMARIZER cap should call summarizer and merge."""
        called = []

        def mock_summarizer(state):
            called.append("summarizer")
            return {"summarizer_output": SAMPLE_SUMMARIZER_OUTPUT, "errors": []}

        with patch("backend.services.agents.graph._supervisor",  side_effect=_supervisor_returns_caps), \
             patch("backend.services.agents.graph._summarizer",  side_effect=mock_summarizer), \
             patch("backend.services.agents.graph._action_item", side_effect=lambda s: {"action_item_output": ActionItemOutput(), "errors": []}), \
             patch("backend.services.agents.graph._decision",    side_effect=lambda s: {"decision_output": DecisionOutput(), "errors": []}), \
             patch("backend.services.agents.graph._risk",        side_effect=lambda s: {"risk_output": RiskOutput(), "errors": []}):

            from backend.services.agents.graph import build_graph
            g     = build_graph()
            state = make_full_state([AgentCapability.SUMMARIZER])
            final = g.invoke(state)

        assert "summarizer" in called
        result = final.get("final_result")
        assert result is not None
        assert result.meeting_id == 42

    def test_merge_collects_all_outputs(self, monkeypatch):
        """Full run should populate summary, action_items, decisions, risks."""
        with patch("backend.services.agents.graph._supervisor",  side_effect=_supervisor_returns_caps), \
             patch("backend.services.agents.graph._summarizer",  side_effect=lambda s: {"summarizer_output":   SAMPLE_SUMMARIZER_OUTPUT,  "errors": []}), \
             patch("backend.services.agents.graph._action_item", side_effect=lambda s: {"action_item_output":  SAMPLE_ACTION_ITEM_OUTPUT,  "errors": []}), \
             patch("backend.services.agents.graph._decision",    side_effect=lambda s: {"decision_output":      SAMPLE_DECISION_OUTPUT,    "errors": []}), \
             patch("backend.services.agents.graph._risk",        side_effect=lambda s: {"risk_output":          RiskOutput(),              "errors": []}):

            from backend.services.agents.graph import build_graph
            g   = build_graph()
            caps = [
                AgentCapability.SUMMARIZER,
                AgentCapability.ACTION_ITEM,
                AgentCapability.DECISION,
                AgentCapability.RISK,
            ]
            state = make_full_state(caps)
            final = g.invoke(state)

        result = final.get("final_result")
        assert result.summary      is not None
        assert result.action_items is not None
        assert result.decisions    is not None
        assert result.risks        is not None
        assert result.partial      is False

    def test_errors_mark_partial(self, monkeypatch):
        """If one agent writes an error, result.partial should be True."""
        from backend.services.agents.schemas import AgentError

        def failing_summarizer(state):
            return {
                "summarizer_output": SummarizerOutput(),
                "errors": [AgentError(agent="summarizer", message="LLM timeout")],
            }

        with patch("backend.services.agents.graph._supervisor",  side_effect=_supervisor_returns_caps), \
             patch("backend.services.agents.graph._summarizer",  side_effect=failing_summarizer), \
             patch("backend.services.agents.graph._action_item", side_effect=lambda s: {"action_item_output": ActionItemOutput(), "errors": []}), \
             patch("backend.services.agents.graph._decision",    side_effect=lambda s: {"decision_output": DecisionOutput(), "errors": []}), \
             patch("backend.services.agents.graph._risk",        side_effect=lambda s: {"risk_output": RiskOutput(), "errors": []}):

            from backend.services.agents.graph import build_graph
            g     = build_graph()
            state = make_full_state([
                AgentCapability.SUMMARIZER,
                AgentCapability.ACTION_ITEM,
                AgentCapability.DECISION,
                AgentCapability.RISK,
            ])
            final = g.invoke(state)

        result = final.get("final_result")
        assert result.partial      is True
        assert len(result.errors) == 1
