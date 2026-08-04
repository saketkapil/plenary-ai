"""
tests/test_datasets.py

Test golden benchmark datasets.
"""

from __future__ import annotations

import pytest

from ..datasets import (
    BenchmarkMeeting,
    get_all_benchmarks,
    create_short_meeting,
    create_long_meeting,
    create_noisy_meeting,
    create_technical_meeting,
    create_business_meeting,
    create_multi_speaker_meeting,
    create_ocr_heavy_meeting,
    create_mixed_language_meeting,
)


class TestGoldenMeetings:
    """Test golden meeting datasets."""
    
    def test_create_short_meeting(self):
        """Test short meeting creation."""
        meeting = create_short_meeting()
        
        assert isinstance(meeting, BenchmarkMeeting)
        assert meeting.meeting_type == "short"
        assert meeting.duration_seconds == 180
        assert meeting.num_speakers == 2
        assert len(meeting.transcript) > 0
        assert len(meeting.speakers) == 2
    
    def test_create_long_meeting(self):
        """Test long meeting creation."""
        meeting = create_long_meeting()
        
        assert meeting.meeting_type == "long"
        assert meeting.duration_seconds > 3000
        assert meeting.num_speakers == 5
    
    def test_create_noisy_meeting(self):
        """Test noisy meeting creation."""
        meeting = create_noisy_meeting()
        
        assert meeting.meeting_type == "noisy"
        assert meeting.num_speakers == 3
        
        # Check confidence levels
        assert any(s.confidence < 0.8 for s in meeting.transcript)
    
    def test_create_technical_meeting(self):
        """Test technical meeting creation."""
        meeting = create_technical_meeting()
        
        assert meeting.meeting_type == "technical"
        assert meeting.num_speakers == 4
        
        # Check for technical terms
        transcript_text = " ".join(s.text for s in meeting.transcript)
        assert "Kubernetes" in transcript_text
        assert "service mesh" in transcript_text.lower()
    
    def test_create_business_meeting(self):
        """Test business meeting creation."""
        meeting = create_business_meeting()
        
        assert meeting.meeting_type == "business"
        assert meeting.num_speakers == 6
        
        # Check for business terms
        transcript_text = " ".join(s.text for s in meeting.transcript)
        assert "revenue" in transcript_text.lower()
        assert "profit" in transcript_text.lower() or "margin" in transcript_text.lower()
    
    def test_create_multi_speaker_meeting(self):
        """Test multi-speaker meeting creation."""
        meeting = create_multi_speaker_meeting()
        
        assert meeting.meeting_type == "multi_speaker"
        assert meeting.num_speakers == 8
        
        # Check speaker IDs
        speaker_ids = [s.speaker_id for s in meeting.speakers]
        assert len(speaker_ids) == 8
        assert len(set(speaker_ids)) == 8  # All unique
    
    def test_create_ocr_heavy_meeting(self):
        """Test OCR-heavy meeting creation."""
        meeting = create_ocr_heavy_meeting()
        
        assert meeting.meeting_type == "ocr_heavy"
        assert meeting.num_speakers == 4
        
        # Check for slide references
        transcript_text = " ".join(s.text for s in meeting.transcript)
        assert "slide" in transcript_text.lower()
    
    def test_create_mixed_language_meeting(self):
        """Test mixed language meeting creation."""
        meeting = create_mixed_language_meeting()
        
        assert meeting.meeting_type == "mixed_language"
        assert meeting.num_speakers == 5
        
        # Check for non-English words
        transcript_text = " ".join(s.text for s in meeting.transcript)
        assert any(lang in transcript_text.lower() for lang in ["hola", "bonjour", "merci"])
    
    def test_get_all_benchmarks(self):
        """Test getting all benchmark meetings."""
        benchmarks = get_all_benchmarks()
        
        assert len(benchmarks) == 8
        assert all(isinstance(b, BenchmarkMeeting) for b in benchmarks)


if __name__ == "__main__":
    pytest.main([__file__, "-v"])