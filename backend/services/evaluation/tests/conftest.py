"""
tests/conftest.py

Pytest configuration for Phase 7 evaluation tests.
"""

from __future__ import annotations

import pytest
import os
import tempfile
import shutil


@pytest.fixture
def temp_dir():
    """Create a temporary directory for test outputs."""
    tmpdir = tempfile.mkdtemp()
    yield tmpdir
    shutil.rmtree(tmpdir)


@pytest.fixture
def evaluation_report_dir(temp_dir):
    """Create evaluation report directory."""
    report_dir = os.path.join(temp_dir, "evaluation_reports")
    os.makedirs(report_dir, exist_ok=True)
    yield report_dir
    shutil.rmtree(report_dir)


@pytest.fixture
def sample_meeting():
    """Create a sample meeting for testing."""
    from backend.services.evaluation import BenchmarkMeeting, Speaker, TranscriptSegment
    
    return BenchmarkMeeting(
        meeting_id="test_001",
        title="Test Meeting",
        description="A test meeting",
        meeting_type="short",
        duration_seconds=120,
        num_speakers=2,
        speakers=[
            Speaker(speaker_id="SPK_001", name="Alice", role="Developer"),
            Speaker(speaker_id="SPK_002", name="Bob", role="Manager"),
        ],
        transcript=[
            TranscriptSegment("SPK_001", "Hello everyone.", 0.0, 2.0),
            TranscriptSegment("SPK_002", "Hi team.", 2.0, 4.0),
            TranscriptSegment("SPK_001", "Let's start the meeting.", 4.0, 6.0),
        ],
        expected_summary="Test meeting started",
        expected_action_items=["Review documentation"],
    )