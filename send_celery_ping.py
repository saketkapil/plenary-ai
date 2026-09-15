# ==============================================================================
# send_celery_ping.py
# Sends a lightweight healthcheck task to the Celery broker and waits for result
# ==============================================================================

import os
import sys
import time
from dotenv import load_dotenv

if os.path.exists(".env.worker"):
    load_dotenv(".env.worker", override=True)
else:
    load_dotenv(".env")

from backend.celery_app import celery_app
from backend.tasks import ping

def mask_url(url: str) -> str:
    if "@" in url:
        proto = url.split("://")[0]
        host = url.split("@")[-1]
        return f"{proto}://***:***@{host}"
    return url

broker_url = os.getenv("CELERY_BROKER_URL") or os.getenv("REDIS_URL", "redis://localhost:6379/0")
print(f"Target Broker: {mask_url(broker_url)}")
print("Publishing 'backend.tasks.ping' to queue 'celery'...")

try:
    async_result = ping.delay()
    print(f"Task Published! Task ID: {async_result.id}")
    print("Waiting for local Celery worker to pick up and execute task (max 15s)...")

    start_time = time.time()
    while time.time() - start_time < 15:
        if async_result.ready():
            res = async_result.result
            print("-------------------------------------------------------")
            print(f"SUCCESS! Worker response received: {res}")
            print(f"Task State: {async_result.state}")
            print(f"Execution Duration: {round(time.time() - start_time, 2)}s")
            print("-------------------------------------------------------")
            print("VERIFICATION: PC/FastAPI -> Redis -> Celery Worker is 100% OPERATIONAL!")
            sys.exit(0)
        time.sleep(0.5)

    print("-------------------------------------------------------")
    print("TIMEOUT: Worker did not return response within 15 seconds.")
    print(f"Current Task State: {async_result.state}")
    print("Troubleshooting:")
    print("1. Is the Celery worker running in another terminal? (.\\run_production_worker.ps1)")
    print("2. Is the worker connected to the EXACT same Redis broker URL?")
    print("-------------------------------------------------------")
    sys.exit(1)

except Exception as exc:
    print(f"ERROR publishing task to broker: {exc}")
    sys.exit(1)
