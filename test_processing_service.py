#!/usr/bin/env python3
"""
test_processing_service.py

Test script for the ProcessingService.

This script tests:
1. Loading and validating meetings
2. Status/progress updates through the lifecycle
3. AI integration (mock)
4. Result persistence
5. Failure handling

Usage:
    python test_processing_service.py
"""

import os
import sys
import traceback

# Add the project root to the path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from sqlalchemy.orm import Session
from backend.database.database import SessionLocal, engine, Base
from backend.models.meeting import Meeting, MeetingStatus
from backend.models.user import User
from backend.services.processing_service import (
    ProcessingService,
    MeetingNotFoundException,
    MeetingAlreadyProcessingException,
    MeetingAlreadyCompletedException,
    InvalidMeetingStateException,
    FileNotUsedException,
    ProcessingException,
)


def setup_test_db():
    """Create test database schema."""
    Base.metadata.create_all(bind=engine)
    print("Test database schema created")


def cleanup_test_db():
    """Drop test database schema."""
    Base.metadata.drop_all(bind=engine)
    print("Test database schema cleaned up")


def create_test_meeting(db: Session, file_key: str = "test_files/test.mp4") -> Meeting:
    """Create a test meeting for processing."""
    # First create a test user if one doesn't exist
    from backend.models.user import User
    user = db.query(User).first()
    if not user:
        user = User(
            full_name="Test User",
            email="test@example.com",
            password_hash="test_hash",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    
    meeting = Meeting(
        title="Test Meeting",
        description="A test meeting for processing",
        uploaded_by=user.id,  # Use the actual user ID
        file_key=file_key,
        file_size=1024,
        mime_type="video/mp4",
        status=MeetingStatus.UPLOADED.value,
        progress=0,
    )
    db.add(meeting)
    db.commit()
    db.refresh(meeting)
    print(f"Created test meeting with ID {meeting.id}")
    return meeting


def test_successful_processing():
    """Test a successful meeting processing pipeline."""
    print("\n" + "=" * 60)
    print("TEST: Successful Processing Pipeline")
    print("=" * 60)
    
    db = SessionLocal()
    try:
        meeting = create_test_meeting(db)
        
        # Process the meeting
        with ProcessingService(db=db) as service:
            processed_meeting = service.process(meeting.id)
        
        # Verify the meeting reached SUMMARY_READY
        assert processed_meeting.status == MeetingStatus.SUMMARY_READY.value, \
            f"Expected status SUMMARY_READY, got {processed_meeting.status}"
        assert processed_meeting.progress == 100, \
            f"Expected progress 100, got {processed_meeting.progress}"
        assert processed_meeting.processing_started_at is not None, \
            "Expected processing_started_at to be set"
        assert processed_meeting.processing_completed_at is not None, \
            "Expected processing_completed_at to be set"
        
        print(f"Meeting {processed_meeting.id} reached SUMMARY_READY")
        print(f"  Status: {processed_meeting.status}")
        print(f"  Progress: {processed_meeting.progress}%")
        
        # Fetch the meeting once using SQLAlchemy 2.x API
        meeting_db = db.get(Meeting, meeting.id)

        # Verify transcript was persisted
<<<<<<< Updated upstream
        refreshed = db.get(Meeting, meeting.id)
        transcripts = refreshed.transcripts
=======
        transcripts = meeting_db.transcripts
>>>>>>> Stashed changes
        assert len(transcripts) > 0, "Expected transcripts to be persisted"
        print(f"Transcripts persisted: {len(transcripts)} segments")

        # Verify OCR was persisted
        ocr_results = meeting_db.ocr_results
        print(f"OCR results persisted: {len(ocr_results)} regions")

        # Verify summary was persisted
<<<<<<< Updated upstream
        summaries = db.get(Meeting, meeting.id).summaries
=======
        summaries = meeting_db.summaries
>>>>>>> Stashed changes
        assert len(summaries) > 0, "Expected summary to be persisted"
        print("Summary persisted")

        # Verify action items were persisted
<<<<<<< Updated upstream
        action_items = db.get(Meeting, meeting.id).action_items
        print(f"Action items persisted: {len(action_items)} items")

        # Verify key decisions were persisted
        key_decisions = db.get(Meeting, meeting.id).key_decisions
        print(f"Key decisions persisted: {len(key_decisions)} decisions")

        # Verify questions were persisted
        questions = db.get(Meeting, meeting.id).meeting_questions
        print(f"Questions persisted: {len(questions)} Q&A pairs")

        # Verify processing logs were created
        logs = db.get(Meeting, meeting.id).processing_logs
=======
        action_items = meeting_db.action_items
        print(f"Action items persisted: {len(action_items)} items")

        # Verify key decisions were persisted
        key_decisions = meeting_db.key_decisions
        print(f"Key decisions persisted: {len(key_decisions)} decisions")

        # Verify questions were persisted
        questions = meeting_db.meeting_questions
        print(f"Questions persisted: {len(questions)} Q&A pairs")

        # Verify processing logs were created
        logs = meeting_db.processing_logs
>>>>>>> Stashed changes
        assert len(logs) > 0, "Expected processing logs to be created"
        print(f"Processing logs created: {len(logs)} entries")

        print("\nSUCCESS: Processing pipeline completed successfully")
        
    except Exception as e:
        print(f"\nFAILED: {e}")
        traceback.print_exc()
        return False
    finally:
        db.close()
    
    return True


def test_meeting_not_found():
    """Test that MeetingNotFoundException is raised for non-existent meeting."""
    print("\n" + "=" * 60)
    print("TEST: Meeting Not Found")
    print("=" * 60)
    
    db = SessionLocal()
    try:
        with ProcessingService(db=db) as service:
            try:
                service.process(99999)  # Non-existent meeting ID
                print("FAILED: Expected MeetingNotFoundException but none was raised")
                return False
            except MeetingNotFoundException as e:
                print(f"Correctly raised MeetingNotFoundException: {e}")
                print("\nSUCCESS: Exception handling works correctly")
                return True
    except Exception as e:
        print(f"\nFAILED: Unexpected exception: {e}")
        traceback.print_exc()
        return False
    finally:
        db.close()


def test_meeting_with_no_file():
    """Test that FileNotUsedException is raised for meetings without files."""
    print("\n" + "=" * 60)
    print("TEST: Meeting Without File")
    print("=" * 60)
    
    db = SessionLocal()
    try:
        # Create a test user first if needed
        user = db.query(User).first()
        if not user:
            user = User(
                full_name="Test User 2",
                email="test2@example.com",
                password_hash="test_hash",
            )
            db.add(user)
            db.commit()
            db.refresh(user)
        
        # Create a meeting without a file
        meeting = Meeting(
            title="Test Meeting No File",
            description="A test meeting without file",
            uploaded_by=user.id,
            status=MeetingStatus.UPLOADED.value,
            progress=0,
        )
        db.add(meeting)
        db.commit()
        db.refresh(meeting)
        print(f"Created test meeting {meeting.id} without file")
        
        with ProcessingService(db=db) as service:
            try:
                service.process(meeting.id)
                print("FAILED: Expected FileNotUsedException but none was raised")
                return False
            except FileNotUsedException as e:
                print(f"Correctly raised FileNotUsedException: {e}")
                print("\nSUCCESS: Exception handling works correctly")
                return True
            except ProcessingException as pe:
                print(f"FAILED: Expected FileNotUsedException but got ProcessingException: {pe}")
                return False
    except Exception as e:
        print(f"\nFAILED: Unexpected exception: {e}")
        traceback.print_exc()
        return False
    finally:
        db.close()


def test_meeting_already_processing():
    """Test that MeetingAlreadyProcessingException is raised."""
    print("\n" + "=" * 60)
    print("TEST: Meeting Already Processing")
    print("=" * 60)
    
    db = SessionLocal()
    try:
        meeting = create_test_meeting(db)
        
        # Manually set status to PROCESSING
        meeting.status = MeetingStatus.PROCESSING.value
        db.commit()
        print(f"Set meeting {meeting.id} status to PROCESSING")
        
        with ProcessingService(db=db) as service:
            try:
                service.process(meeting.id)
                print("FAILED: Expected MeetingAlreadyProcessingException but none was raised")
                return False
            except MeetingAlreadyProcessingException as e:
                print(f"Correctly raised MeetingAlreadyProcessingException: {e}")
                print("\nSUCCESS: Exception handling works correctly")
                return True
            except ProcessingException as pe:
                # The exception is wrapped in ProcessingException by the process() method
                if "already being processed" in str(pe):
                    print(f"Correctly raised MeetingAlreadyProcessingException (wrapped): {pe}")
                    print("\nSUCCESS: Exception handling works correctly")
                    return True
                print(f"FAILED: Unexpected ProcessingException: {pe}")
                return False
    except Exception as e:
        print(f"\nFAILED: Unexpected exception: {e}")
        traceback.print_exc()
        return False
    finally:
        db.close()


def test_meeting_already_completed():
    """Test that MeetingAlreadyCompletedException is raised."""
    print("\n" + "=" * 60)
    print("TEST: Meeting Already Completed")
    print("=" * 60)
    
    db = SessionLocal()
    try:
        meeting = create_test_meeting(db)
        
        # Manually set status to SUMMARY_READY
        meeting.status = MeetingStatus.SUMMARY_READY.value
        meeting.progress = 100
        db.commit()
        print(f"Set meeting {meeting.id} status to SUMMARY_READY")
        
        with ProcessingService(db=db) as service:
            try:
                service.process(meeting.id)
                print("FAILED: Expected MeetingAlreadyCompletedException but none was raised")
                return False
            except MeetingAlreadyCompletedException as e:
                print(f"Correctly raised MeetingAlreadyCompletedException: {e}")
                print("\nSUCCESS: Exception handling works correctly")
                return True
            except ProcessingException as pe:
                # The exception is wrapped in ProcessingException by the process() method
                if "already been processed" in str(pe):
                    print(f"Correctly raised MeetingAlreadyCompletedException (wrapped): {pe}")
                    print("\nSUCCESS: Exception handling works correctly")
                    return True
                print(f"FAILED: Unexpected ProcessingException: {pe}")
                return False
    except Exception as e:
        print(f"\nFAILED: Unexpected exception: {e}")
        traceback.print_exc()
        return False
    finally:
        db.close()


def test_failure_handling():
    """Test that failed processing sets status to FAILED."""
    print("\n" + "=" * 60)
    print("TEST: Failure Handling")
    print("=" * 60)
    
    db = SessionLocal()
    try:
        meeting = create_test_meeting(db)
        
        class FailingAI:
            def transcribe_audio(self, file_path, file_type):
                raise Exception("AI Service Unavailable")
            
            def extract_ocr(self, file_path, file_type):
                pass
            
            def generate_summary(self, text, meeting_type=None):
                pass
            
            def extract_insights(self, text):
                pass
        
        service = ProcessingService(db=db, ai_client=FailingAI())
        try:
            service.process(meeting.id)
            print("FAILED: Expected ProcessingException but none was raised")
            return False
        except Exception as e:
            print(f"Correctly raised exception during processing: {e}")
        
        # Refresh the meeting to get the latest state
        db.refresh(meeting)
        
        # Verify the meeting is marked as FAILED
        assert meeting.status == MeetingStatus.FAILED.value, \
            f"Expected status FAILED, got {meeting.status}"
        assert meeting.error_message is not None, \
            "Expected error_message to be set"
        assert meeting.processing_completed_at is not None, \
            "Expected processing_completed_at to be set"
        
        print(f"Meeting {meeting.id} correctly marked as FAILED")
        print(f"  Status: {meeting.status}")
        print(f"  Error: {meeting.error_message}")
        
        # Verify no meeting is stuck in PROCESSING
        assert meeting.status != MeetingStatus.PROCESSING.value, \
            "Meeting should not be stuck in PROCESSING after failure"
        print(f"No meeting stuck in PROCESSING after failure")
        
        print("\nSUCCESS: Failure handling works correctly")
        return True
        
    except Exception as e:
        print(f"\nFAILED: {e}")
        traceback.print_exc()
        return False
    finally:
        db.close()


def main():
    """Run all tests."""
    print("\n" + "=" * 60)
    print("PROCESSING SERVICE TEST SUITE")
    print("=" * 60)
    
    # Setup
    setup_test_db()
    
    try:
        # Run tests
        results = []
        
        results.append(("Successful Processing", test_successful_processing()))
        results.append(("Meeting Not Found", test_meeting_not_found()))
        results.append(("Meeting Without File", test_meeting_with_no_file()))
        results.append(("Meeting Already Processing", test_meeting_already_processing()))
        results.append(("Meeting Already Completed", test_meeting_already_completed()))
        results.append(("Failure Handling", test_failure_handling()))
        
        # Print summary
        print("\n" + "=" * 60)
        print("TEST SUMMARY")
        print("=" * 60)
        
        passed = sum(1 for _, result in results if result)
        total = len(results)
        
        for name, result in results:
            status = "PASS" if result else "FAIL"
            print(f"{status}: {name}")
        
        print(f"\nTotal: {passed}/{total} tests passed")
        
        if passed == total:
            print("\nALL TESTS PASSED")
            return 0
        else:
            print(f"\n{total - passed} TEST(S) FAILED")
            return 1
            
    finally:
        # Cleanup
        cleanup_test_db()


if __name__ == "__main__":
    sys.exit(main())