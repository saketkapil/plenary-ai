"""
tests/test_models.py

Test model benchmarking.
"""

from __future__ import annotations

import pytest

from ..models import (
    ModelConfig,
    get_all_models,
    get_model_by_name,
    ModelBenchmark,
)


class TestModelConfig:
    """Test model configuration."""
    
    def test_model_config_creation(self):
        """Test model config creation."""
        config = ModelConfig(
            name="Test Model",
            provider="test",
            model_id="test-1",
            cost_per_token=0.001,
        )
        
        assert config.name == "Test Model"
        assert config.provider == "test"
        assert config.model_id == "test-1"
        assert config.full_name == "test/test-1"
    
    def test_get_all_models(self):
        """Test getting all models."""
        models = get_all_models()
        
        assert len(models) > 0
        assert all(isinstance(m, ModelConfig) for m in models)
    
    def test_get_model_by_name(self):
        """Test getting model by name."""
        models = get_all_models()
        if models:
            model = get_model_by_name(models[0].name)
            assert model.name == models[0].name
    
    def test_get_model_not_found(self):
        """Test getting non-existent model."""
        with pytest.raises(ValueError):
            get_model_by_name("NonExistentModel")


class TestModelBenchmark:
    """Test model benchmarking."""
    
    def test_run_benchmark(self):
        """Test running benchmark."""
        models = get_all_models()[:3]  # Test with 3 models
        
        benchmark = ModelBenchmark(models)
        results = benchmark.run_benchmark("Test prompt")
        
        assert len(results) == len(models)
        assert all(r.model_name in [m.name for m in models] for r in results)
    
    def test_get_best_model(self):
        """Test getting best model."""
        models = get_all_models()[:2]
        
        benchmark = ModelBenchmark(models)
        benchmark.run_benchmark("Test prompt")
        
        best = benchmark.get_best_model("quality_score")
        assert best is not None or len(benchmark.results) == 0
    
    def test_to_dict(self):
        """Test converting to dictionary."""
        models = get_all_models()[:2]
        
        benchmark = ModelBenchmark(models)
        benchmark.run_benchmark("Test prompt")
        
        result_dict = benchmark.to_dict()
        
        assert "results" in result_dict
        assert "best_by_quality" in result_dict


if __name__ == "__main__":
    pytest.main([__file__, "-v"])