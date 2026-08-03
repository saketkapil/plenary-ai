"""
evaluation/reports/__init__.py

Report Generation Module for Phase 7.

Contains:
- BenchmarkReport: Individual report
- BenchmarkReportGenerator: Report generation utility
"""

from __future__ import annotations

from .generate import BenchmarkReport, BenchmarkReportGenerator

__all__ = [
    "BenchmarkReport",
    "BenchmarkReportGenerator",
]