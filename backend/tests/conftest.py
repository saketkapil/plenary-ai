"""
Shared pytest configuration for backend tests.
"""

import warnings


def pytest_configure(config):
    """
    Suppress third-party warnings that we cannot fix ourselves:

    1. StarletteDeprecationWarning — starlette.testclient fires this during
       pytest's import phase (before filterwarnings rules are applied) because
       it imports httpx at module level. The fix is to install httpx2; we don't
       control starlette's release cycle.

    2. supabase DeprecationWarning — supabase 2.x passes deprecated 'timeout'
       and 'verify' kwargs to the http client. Will clear when supabase bumps.

    3. asyncpg RuntimeWarning — connection pool teardown fires a coroutine
       warning on test cleanup when the async Postgres engine is partially
       torn down while the test client is still active. Not a code bug.
    """
    warnings.filterwarnings(
        "ignore",
        message=".*httpx.*starlette.*|.*Using `httpx`.*deprecated.*",
        category=Warning,
    )
    warnings.filterwarnings(
        "ignore",
        message=".*timeout.*deprecated.*|.*verify.*deprecated.*",
        category=DeprecationWarning,
        module="supabase",
    )
    warnings.filterwarnings(
        "ignore",
        message=".*coroutine.*was never awaited.*",
        category=RuntimeWarning,
    )
