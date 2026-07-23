"""
Complete API workflow test for Plenary AI Phase 2.

Tests the entire flow:
1. Register user
2. Login
3. Create meeting
4. Upload file to meeting
5. List meetings
6. Get meeting details
7. Generate download URL
8. Delete meeting
"""

import requests
import json
import os
from io import BytesIO

BASE_URL = "http://localhost:8000"

# Test user credentials
TEST_USER = {
    "full_name": "Test User",
    "email": f"test_{os.urandom(4).hex()}@example.com",
    "password": "TestPassword123!"
}

def print_step(step_num, description):
    """Print a formatted step header."""
    print(f"\n{'='*70}")
    print(f"STEP {step_num}: {description}")
    print(f"{'='*70}")

def print_response(response):
    """Print response status and body."""
    print(f"Status: {response.status_code}")
    try:
        print(f"Response: {json.dumps(response.json(), indent=2)}")
    except:
        print(f"Response: {response.text}")

def test_workflow():
    """Execute the complete test workflow."""
    
    print(f"\n{'#'*70}")
    print("# PLENARY AI - PHASE 2 BACKEND TEST")
    print(f"{'#'*70}")
    print(f"Base URL: {BASE_URL}")
    print(f"Test User: {TEST_USER['email']}")
    
    # ==========================================================================
    # STEP 1: Register
    # ==========================================================================
    print_step(1, "Register New User")
    response = requests.post(
        f"{BASE_URL}/register",
        json=TEST_USER
    )
    print_response(response)
    
    if response.status_code != 201:
        print("\n❌ Registration failed!")
        return False
    
    print("✓ Registration successful")
    
    # ==========================================================================
    # STEP 2: Login
    # ==========================================================================
    print_step(2, "Login")
    response = requests.post(
        f"{BASE_URL}/login",
        json={
            "email": TEST_USER["email"],
            "password": TEST_USER["password"]
        }
    )
    print_response(response)
    
    if response.status_code != 200:
        print("\n❌ Login failed!")
        return False
    
    token_data = response.json()
    access_token = token_data["access_token"]
    print(f"✓ Login successful")
    print(f"  Token (first 20 chars): {access_token[:20]}...")
    
    # Set up authorization header
    headers = {
        "Authorization": f"Bearer {access_token}"
    }
    
    # ==========================================================================
    # STEP 3: Test Authorization with /me
    # ==========================================================================
    print_step(3, "Test Authorization (GET /me)")
    response = requests.get(
        f"{BASE_URL}/me",
        headers=headers
    )
    print_response(response)
    
    if response.status_code != 200:
        print("\n❌ Authorization test failed!")
        return False
    
    print("✓ Authorization working")
    
    # ==========================================================================
    # STEP 4: Create Meeting
    # ==========================================================================
    print_step(4, "Create Meeting")
    response = requests.post(
        f"{BASE_URL}/meetings",
        headers=headers,
        json={
            "title": "Test Meeting - API Workflow",
            "description": "This is a test meeting created by the automated test script"
        }
    )
    print_response(response)
    
    if response.status_code != 201:
        print("\n❌ Meeting creation failed!")
        return False
    
    meeting_data = response.json()
    meeting_id = meeting_data["id"]
    print(f"✓ Meeting created with ID: {meeting_id}")
    
    # ==========================================================================
    # STEP 5: List Meetings (Before Upload)
    # ==========================================================================
    print_step(5, "List Meetings (Before Upload)")
    response = requests.get(
        f"{BASE_URL}/meetings",
        headers=headers
    )
    print_response(response)
    
    if response.status_code != 200:
        print("\n❌ List meetings failed!")
        return False
    
    meetings = response.json()
    print(f"✓ Found {len(meetings)} meeting(s)")
    
    # ==========================================================================
    # STEP 6: Upload File to Meeting
    # ==========================================================================
    print_step(6, "Upload File to Meeting")
    
    # Create a small test file (simulating an MP3)
    test_file_content = b"This is a test file content simulating an audio file." * 100
    test_file = BytesIO(test_file_content)
    
    files = {
        'file': ('test_audio.mp3', test_file, 'audio/mpeg')
    }
    
    response = requests.post(
        f"{BASE_URL}/meetings/{meeting_id}/upload",
        headers=headers,
        files=files
    )
    print_response(response)
    
    if response.status_code != 200:
        print("\n❌ File upload failed!")
        print("Note: This might fail if Supabase credentials are not configured.")
        print("Check your .env file for SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY")
        return False
    
    upload_data = response.json()
    print(f"✓ File uploaded successfully")
    print(f"  File size: {upload_data.get('file_size')} bytes")
    print(f"  MIME type: {upload_data.get('mime_type')}")
    print(f"  Status: {upload_data.get('status')}")
    
    # ==========================================================================
    # STEP 7: Get Meeting Details
    # ==========================================================================
    print_step(7, "Get Meeting Details")
    response = requests.get(
        f"{BASE_URL}/meetings/{meeting_id}",
        headers=headers
    )
    print_response(response)
    
    if response.status_code != 200:
        print("\n❌ Get meeting details failed!")
        return False
    
    print("✓ Meeting details retrieved")
    
    # ==========================================================================
    # STEP 8: List Meetings (After Upload)
    # ==========================================================================
    print_step(8, "List Meetings (After Upload)")
    response = requests.get(
        f"{BASE_URL}/meetings?skip=0&limit=10",
        headers=headers
    )
    print_response(response)
    
    if response.status_code != 200:
        print("\n❌ List meetings failed!")
        return False
    
    meetings = response.json()
    print(f"✓ Found {len(meetings)} meeting(s)")
    
    # ==========================================================================
    # STEP 9: Generate Download URL
    # ==========================================================================
    print_step(9, "Generate Download URL")
    response = requests.get(
        f"{BASE_URL}/meetings/{meeting_id}/download",
        headers=headers
    )
    print_response(response)
    
    if response.status_code != 200:
        print("\n❌ Generate download URL failed!")
        return False
    
    download_data = response.json()
    print(f"✓ Download URL generated")
    print(f"  Expires in: {download_data.get('expires_in')} seconds")
    print(f"  URL (first 50 chars): {download_data.get('download_url')[:50]}...")
    
    # ==========================================================================
    # STEP 10: Delete Meeting
    # ==========================================================================
    print_step(10, "Delete Meeting")
    response = requests.delete(
        f"{BASE_URL}/meetings/{meeting_id}",
        headers=headers
    )
    print(f"Status: {response.status_code}")
    
    if response.status_code != 204:
        print("\n❌ Delete meeting failed!")
        return False
    
    print("✓ Meeting deleted successfully")
    
    # ==========================================================================
    # STEP 11: Verify Deletion
    # ==========================================================================
    print_step(11, "Verify Deletion")
    response = requests.get(
        f"{BASE_URL}/meetings/{meeting_id}",
        headers=headers
    )
    print(f"Status: {response.status_code}")
    
    if response.status_code != 404:
        print("\n❌ Meeting still exists after deletion!")
        return False
    
    print("✓ Meeting successfully deleted (404 returned)")
    
    # ==========================================================================
    # FINAL RESULT
    # ==========================================================================
    print(f"\n{'='*70}")
    print("✅ ALL TESTS PASSED!")
    print(f"{'='*70}")
    print("\nWorkflow Summary:")
    print("  ✓ User registration")
    print("  ✓ User login")
    print("  ✓ JWT authorization")
    print("  ✓ Meeting creation")
    print("  ✓ File upload")
    print("  ✓ Meeting listing with pagination")
    print("  ✓ Meeting details retrieval")
    print("  ✓ Signed download URL generation")
    print("  ✓ Meeting deletion (with storage cleanup)")
    print(f"\n{'='*70}")
    
    return True


if __name__ == "__main__":
    try:
        success = test_workflow()
        if not success:
            print("\n❌ TEST WORKFLOW FAILED")
            exit(1)
    except requests.exceptions.ConnectionError:
        print("\n❌ Cannot connect to server. Make sure the backend is running at http://localhost:8000")
        exit(1)
    except Exception as e:
        print(f"\n❌ Unexpected error: {e}")
        import traceback
        traceback.print_exc()
        exit(1)
