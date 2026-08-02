#!/usr/bin/env python3
"""Test Phase 4 via HTTP endpoint"""

import requests
import json

url = 'http://localhost:8000/meetings/62/intelligence'
headers = {'Content-Type': 'application/json'}
payload = {
    'capabilities': ['summarizer', 'action_item', 'decision', 'risk']
}

print("=" * 60)
print("TESTING PHASE 4 VIA HTTP ENDPOINT")
print("=" * 60)
print(f"POST {url}")
print(f"Payload: {json.dumps(payload, indent=2)}")
print()

try:
    response = requests.post(url, json=payload, headers=headers, timeout=60)
    print(f"Response Status: {response.status_code}")
    
    if response.status_code == 200:
        result = response.json()
        print("\nSUCCESS - Intelligence endpoint working!")
        print(f"\nResponse:")
        print(json.dumps(result, indent=2)[:500])
        print("... (truncated)")
    elif response.status_code == 404:
        print("ERROR: Endpoint not found (404)")
        print(f"Response: {response.text[:300]}")
    elif response.status_code == 401:
        print("ERROR: Not authenticated (401)")
        print("Note: Endpoint requires JWT token")
    else:
        print(f"ERROR: HTTP {response.status_code}")
        print(f"Response: {response.text[:300]}")
        
except requests.exceptions.ConnectionError:
    print("ERROR: Cannot connect to FastAPI server")
    print("Make sure uvicorn is running: uvicorn backend.main:app --reload")
except Exception as e:
    print(f"ERROR: {type(e).__name__}: {e}")

print()
print("=" * 60)
