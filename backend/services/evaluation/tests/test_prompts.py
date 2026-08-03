"""
tests/test_prompts.py

Test prompt benchmarking.
"""

from __future__ import annotations

import pytest

from ..prompts import PromptBenchmark, PromptVersion, create_default_prompts


class TestPromptBenchmark:
    """Test prompt benchmarking."""
    
    def test_create_default_prompts(self):
        """Test default prompt creation."""
        benchmark = create_default_prompts()
        
        assert len(benchmark.versions) == 4
        assert "Version 1" in benchmark.versions
        assert "Compressed" in benchmark.versions
        assert "Optimized" in benchmark.versions
    
    def test_add_version(self):
        """Test adding prompt version."""
        benchmark = PromptBenchmark()
        
        version = PromptVersion(
            name="Test",
            template="Test: {input}",
            description="Test version"
        )
        
        benchmark.add_version(version)
        
        assert benchmark.get_version("Test") == version
    
    def test_compare_versions(self):
        """Test version comparison."""
        benchmark = PromptBenchmark()
        
        benchmark.add_version(PromptVersion(
            name="A",
            template="Hello world",
        ))
        benchmark.add_version(PromptVersion(
            name="B",
            template="Hello universe",
        ))
        
        comparison = benchmark.compare_versions()
        
        assert "versions" in comparison
        assert "differences" in comparison
        assert len(comparison["versions"]) == 2
    
    def test_generate_comparison_report(self):
        """Test comparison report generation."""
        benchmark = PromptBenchmark()
        
        benchmark.add_version(PromptVersion(
            name="A",
            template="Hello world",
        ))
        benchmark.add_version(PromptVersion(
            name="B",
            template="Hello universe",
        ))
        
        report = benchmark.generate_comparison_report()
        
        assert "# Prompt Comparison Report" in report
        assert "## Versions" in report


if __name__ == "__main__":
    pytest.main([__file__, "-v"])