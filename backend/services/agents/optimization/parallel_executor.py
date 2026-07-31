"""
backend/services/agents/optimization/parallel_executor.py

Phase 6.4 — Parallel Agent Execution Optimizer.

Enhances LangGraph's default fan-out with:
  - Per-agent timeout enforcement
  - Automatic retry on transient failure (with back-off)
  - Partial completion — collect all succeeded results even if one fails
  - Graceful cancellation (TimeoutError surfaced as AgentError)
  - Dependency-aware ordering (some agents need summarizer output first)
  - Execution plan logging

Design notes
------------
LangGraph already fans out via Send(). This module wraps the Python-level
execution of agent node callables using concurrent.futures so we can
impose wall-clock timeouts per node.  The graph topology itself is
unchanged — we only replace the inner "run this function and collect
its output" step with a timeout-aware version.

The main entry point is run_nodes_parallel(), which accepts a list of
(agent_name, node_fn, state) tuples and returns a merged state dict
with results from all nodes that succeeded within their timeout.

Public API
----------
    executor = ParallelExecutor()

    results = executor.run_nodes_parallel(
        nodes = [
            ("summarizer",  summarizer_node,  state),
            ("action_item", action_item_node, state),
            ("decision",    decision_node,    state),
            ("risk",        risk_node,        state),
        ],
        timeout_per_agent = {"summarizer": 30, "action_item": 20},
        default_timeout   = 25,
        max_retries       = 1,
    )
    # results: dict merged from all succeeded nodes

    plan = executor.build_execution_plan(requested_caps)
    # plan: list of parallel groups respecting dependencies
"""

from __future__ import annotations

import logging
import time
from concurrent.futures import Future, ThreadPoolExecutor, TimeoutError as FutureTimeout
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Tuple

from backend.services.agents.schemas import AgentCapability, AgentError

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Dependency graph — which agents require which outputs before running
# ---------------------------------------------------------------------------

# Format: capability → set of capabilities whose output it needs in state
AGENT_DEPENDENCIES: Dict[AgentCapability, List[AgentCapability]] = {
    # Analytical agents have no intra-group dependencies
    AgentCapability.SUMMARIZER:      [],
    AgentCapability.ACTION_ITEM:     [],
    AgentCapability.DECISION:        [],
    AgentCapability.RISK:            [],
    # QA needs the analytical outputs for context
    AgentCapability.QA:              [
        AgentCapability.SUMMARIZER,
        AgentCapability.ACTION_ITEM,
        AgentCapability.DECISION,
        AgentCapability.RISK,
    ],
    # Post-analytical agents need full analytical fan-in
    AgentCapability.FOLLOW_UP:       [
        AgentCapability.SUMMARIZER,
        AgentCapability.ACTION_ITEM,
        AgentCapability.DECISION,
    ],
    AgentCapability.INSIGHTS:        [
        AgentCapability.SUMMARIZER,
        AgentCapability.ACTION_ITEM,
        AgentCapability.DECISION,
        AgentCapability.RISK,
    ],
    AgentCapability.RECOMMENDATIONS: [
        AgentCapability.SUMMARIZER,
        AgentCapability.ACTION_ITEM,
        AgentCapability.DECISION,
        AgentCapability.RISK,
    ],
}

# Default per-agent timeouts (seconds)
DEFAULT_AGENT_TIMEOUTS: Dict[str, int] = {
    "supervisor":      15,
    "summarizer":      45,
    "action_item":     30,
    "decision":        30,
    "risk":            30,
    "qa":              30,
    "follow_up":       45,
    "insights":        45,
    "recommendations": 45,
    "__default__":     30,
}


# ---------------------------------------------------------------------------
# Execution result per node
# ---------------------------------------------------------------------------

@dataclass
class NodeResult:
    agent:      str
    success:    bool
    output:     Optional[Dict[str, Any]] = None
    error:      Optional[AgentError]     = None
    duration_s: float                    = 0.0
    retries:    int                      = 0


# ---------------------------------------------------------------------------
# Parallel Executor
# ---------------------------------------------------------------------------

class ParallelExecutor:
    """
    Thread-pool-based parallel execution of LangGraph node callables
    with timeout, retry, and partial completion.
    """

    def __init__(
        self,
        max_workers:     int = 8,
        default_timeout: int = 30,
        max_retries:     int = 1,
    ) -> None:
        self.max_workers     = max_workers
        self.default_timeout = default_timeout
        self.max_retries     = max_retries

    # ------------------------------------------------------------------
    # Main entry point
    # ------------------------------------------------------------------

    def run_nodes_parallel(
        self,
        nodes: List[Tuple[str, Callable, Any]],
        timeout_per_agent: Optional[Dict[str, int]] = None,
        default_timeout:   Optional[int]            = None,
        max_retries:       Optional[int]             = None,
    ) -> Tuple[Dict[str, Any], List[AgentError]]:
        """
        Run multiple agent node callables in parallel with timeouts.

        Parameters
        ----------
        nodes : list of (agent_name, node_fn, state)
            Each tuple is one agent to run.
        timeout_per_agent : dict, optional
            Per-agent timeout overrides (seconds).
        default_timeout : int, optional
            Fallback timeout if agent not in timeout_per_agent.
        max_retries : int, optional
            How many times to retry a failed/timed-out node.

        Returns
        -------
        (merged_state_dict, errors)
            merged_state_dict: dict merging all succeeded node outputs
            errors: list of AgentError for all failed/timed-out nodes
        """
        timeouts = {
            **DEFAULT_AGENT_TIMEOUTS,
            **(timeout_per_agent or {}),
        }
        t_default = default_timeout or self.default_timeout
        retries   = max_retries if max_retries is not None else self.max_retries

        results: List[NodeResult] = []

        with ThreadPoolExecutor(max_workers=self.max_workers) as pool:
            futures: Dict[Future, Tuple[str, Callable, Any]] = {}

            for agent_name, node_fn, state in nodes:
                fut = pool.submit(node_fn, state)
                futures[fut] = (agent_name, node_fn, state)

            for fut, (agent_name, node_fn, state) in futures.items():
                timeout_s = timeouts.get(agent_name, t_default)
                result    = self._collect_future(
                    fut        = fut,
                    agent      = agent_name,
                    node_fn    = node_fn,
                    state      = state,
                    timeout_s  = timeout_s,
                    retries    = retries,
                    pool       = pool,
                )
                results.append(result)

        # Merge succeeded outputs
        merged: Dict[str, Any] = {}
        errors: List[AgentError] = []

        for r in results:
            if r.success and r.output:
                merged.update(r.output)
            if r.error:
                errors.append(r.error)

            logger.info(
                "ParallelExecutor: [%s] success=%s  %.2fs  retries=%d%s",
                r.agent, r.success, r.duration_s, r.retries,
                f"  error={r.error.message[:60]}" if r.error else "",
            )

        return merged, errors

    # ------------------------------------------------------------------
    # Dependency-aware execution plan
    # ------------------------------------------------------------------

    def build_execution_plan(
        self,
        requested_caps: List[AgentCapability],
    ) -> List[List[AgentCapability]]:
        """
        Build a topologically sorted execution plan respecting dependencies.

        Returns a list of groups; each group can run in parallel.
        The next group only starts when the previous completes.

        Example for [SUMMARIZER, ACTION_ITEM, DECISION, INSIGHTS, QA]:
            Group 0: [SUMMARIZER, ACTION_ITEM, DECISION]  — no deps
            Group 1: [QA, INSIGHTS]                        — depend on Group 0
        """
        requested_set = set(requested_caps)
        plan:   List[List[AgentCapability]] = []
        placed: set = set()

        max_iterations = len(requested_caps) + 1
        iteration = 0

        while len(placed) < len(requested_set) and iteration < max_iterations:
            iteration += 1
            group: List[AgentCapability] = []

            for cap in requested_caps:
                if cap in placed:
                    continue
                deps = AGENT_DEPENDENCIES.get(cap, [])
                # Only include deps that were actually requested
                required = [d for d in deps if d in requested_set]
                # Ready if all required deps already placed
                if all(d in placed for d in required):
                    group.append(cap)

            if not group:
                # Circular dependency or unresolvable — add remaining as-is
                remaining = [c for c in requested_caps if c not in placed]
                logger.warning(
                    "ParallelExecutor: could not resolve deps for %s — adding unordered",
                    [c.value for c in remaining],
                )
                plan.append(remaining)
                break

            plan.append(group)
            placed.update(group)

        logger.debug(
            "ParallelExecutor: execution plan = %s",
            [[c.value for c in g] for g in plan],
        )
        return plan

    # ------------------------------------------------------------------
    # Internal
    # ------------------------------------------------------------------

    def _collect_future(
        self,
        fut:       Future,
        agent:     str,
        node_fn:   Callable,
        state:     Any,
        timeout_s: int,
        retries:   int,
        pool:      ThreadPoolExecutor,
    ) -> NodeResult:
        """Collect a Future result, applying timeout and retry logic."""
        attempt = 0
        last_error: Optional[str] = None

        while attempt <= retries:
            start = time.monotonic()
            try:
                output = fut.result(timeout=timeout_s)
                return NodeResult(
                    agent      = agent,
                    success    = True,
                    output     = output,
                    duration_s = time.monotonic() - start,
                    retries    = attempt,
                )

            except FutureTimeout:
                last_error = f"Agent '{agent}' timed out after {timeout_s}s"
                logger.warning("ParallelExecutor: %s (attempt %d)", last_error, attempt + 1)

            except Exception as exc:
                last_error = f"Agent '{agent}' raised {type(exc).__name__}: {exc}"
                logger.warning("ParallelExecutor: %s (attempt %d)", last_error, attempt + 1)

            # Retry: submit a new future
            attempt += 1
            if attempt <= retries:
                logger.info(
                    "ParallelExecutor: retrying '%s' (attempt %d/%d)",
                    agent, attempt + 1, retries + 1,
                )
                fut = pool.submit(node_fn, state)
                time.sleep(min(2 ** (attempt - 1), 8))  # exponential back-off

        return NodeResult(
            agent      = agent,
            success    = False,
            error      = AgentError(
                agent   = agent,
                message = last_error or f"Agent '{agent}' failed",
                retries = retries,
            ),
            duration_s = time.monotonic() - start,
            retries    = retries,
        )


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------

parallel_executor = ParallelExecutor()
