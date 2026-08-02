#!/usr/bin/env python3
"""Test Phase 4 Multi-Agent System"""

from backend.services.agents.orchestrator import run_meeting_intelligence
from backend.services.agents.schemas import AgentCapability
from backend.database.database import SessionLocal

db = SessionLocal()
try:
    print("=" * 60)
    print("TESTING PHASE 4: MULTI-AGENT INTELLIGENCE")
    print("=" * 60)
    print(f"Meeting ID: 62")
    print(f"Requested capabilities: SUMMARIZER")
    print()
    
    result = run_meeting_intelligence(
        meeting_id=62,
        requested_caps=[AgentCapability.SUMMARIZER],
        db=db,
        use_cache=False,
    )
    
    print("RESULT:")
    print(f"  Status: {'PARTIAL' if result.partial else 'COMPLETE'}")
    print(f"  Meeting: {result.meeting_id}")
    print(f"  Errors: {len(result.errors)}")
    
    if result.summary:
        print(f"\n  SUMMARY OUTPUT:")
        print(f"    Executive: {result.summary.executive_summary[:100]}...")
        print(f"    Detailed: {result.summary.detailed_summary[:100]}...")
        print(f"    Highlights: {len(result.summary.key_highlights)} items")
        print(f"    Discussion points: {len(result.summary.discussion_points)} items")
    
    if result.errors:
        print(f"\n  ERRORS:")
        for e in result.errors:
            print(f"    - {e.agent}: {e.message}")
    
    print()
    print("=" * 60)
    print("PHASE 4 TEST COMPLETE")
    print("=" * 60)
    
finally:
    db.close()
