# Phase 7: AI Evaluation & Benchmarking Guide

This guide explains how to use the AI Evaluation & Benchmarking Framework (Phase 7) for your Meeting Intelligence System.

## Overview

Phase 7 provides comprehensive evaluation, benchmarking, and monitoring capabilities for your AI-powered meeting system. It includes:

- **Golden Benchmark Datasets**: 8 synthetic meeting types for testing
- **Evaluation Metrics**: Speech, OCR, RAG, LLM Quality, Performance
- **Agent Evaluators**: 7 agent-specific evaluators
- **Prompt Benchmarking**: Compare prompt versions
- **Model Benchmarking**: Compare LLM models
- **Report Generation**: Markdown, JSON, CSV reports
- **Automated Tests**: pytest suite for 100% coverage

## Architecture

```
backend/services/evaluation/
├── __init__.py              # Main package exports
├── datasets/                # Golden benchmark datasets
│   ├── __init__.py
│   └── golden_meetings.py   # 8 meeting types
├── metrics/                 # Evaluation metrics
│   ├── __init__.py
│   ├── speech.py            # WER, Speaker Attribution
│   ├── ocr.py               # OCR Precision/Recall
│   ├── rag.py               # RAG Metrics
│   ├── llm_quality.py       # Faithfulness, Hallucination
│   ├── performance.py       # Latency, Cost, Cache
│   └── combined.py          # Combined score
├── agents/                  # Agent evaluators
│   ├── __init__.py
│   ├── base.py              # Base evaluator class
│   ├── summarizer.py
│   ├── action_item.py
│   ├── decision.py
│   ├── risk.py
│   ├── qa.py
│   ├── follow_up.py
│   └── supervisor.py
├── prompts/                 # Prompt benchmarking
│   ├── __init__.py
│   └── benchmark.py
├── models/                  # Model benchmarking
│   ├── __init__.py
│   ├── config.py
│   └── benchmark.py
├── reports/                 # Report generation
│   ├── __init__.py
│   └── generate.py
└── tests/                   # Test suite
    ├── __init__.py
    ├── test_datasets.py
    ├── test_metrics.py
    ├── test_agents.py
    └── test_prompts.py
```

## Installation

```bash
# Install Phase 7 dependencies
pip install deepeval==0.11.0
pip install ragas==0.1.10
pip install pytest==8.0.0
```

## Quick Start

### 1. Evaluate a Meeting

```python
from backend.services.evaluation import (
    BenchmarkMeeting,
    SummarizerEvaluator,
    PerformanceMetrics,
    CombinedMetrics,
    BenchmarkReportGenerator,
)

# Load or process a meeting
meeting = BenchmarkMeeting(...)  # Your meeting data

# Evaluate agents
summarizer = SummarizerEvaluator()
result = summarizer.evaluate(
    input_data={"transcript": meeting.transcript},
    output_data={"summary": meeting.summary}
)

# Generate report
generator = BenchmarkReportGenerator()
report = generator.generate_report(
    meeting_id=meeting.meeting_id,
    meeting_title=meeting.title,
    evaluation_results=[result]
)
```

### 2. Run Benchmark Suite

```python
from backend.services.evaluation import get_all_benchmarks

# Get all benchmark meetings
benchmarks = get_all_benchmarks()

for meeting in benchmarks:
    print(f"Evaluating: {meeting.title}")
    # Process and evaluate each meeting
```

### 3. Compare Models

```python
from backend.services.evaluation import ModelBenchmark, get_all_models

# Get models
models = get_all_models()

# Benchmark them
benchmark = ModelBenchmark(models)
results = benchmark.run_benchmark("Test prompt")

# Get best model
best = benchmark.get_best_model("quality")
print(f"Best model: {best.name}")
```

## Evaluation Metrics

### Speech Metrics
- **WER** (Word Error Rate): Lower is better
- **Speaker Attribution**: Accuracy of speaker labeling

### OCR Metrics
- **Precision**: Correct OCR detections
- **Recall**: Captured text coverage
- **Accuracy**: Character-level accuracy

### RAG Metrics
- **Retrieval Precision**: Relevant documents retrieved
- **Retrieval Recall**: Coverage of relevant documents
- **Context Relevance**: Query-context alignment
- **Answer Grounding**: Answer supports from context

### LLM Quality Metrics
- **Answer Relevance**: Alignment with query
- **Faithfulness**: Grounded in context
- **Hallucination Rate**: False information ratio
- **Toxicity Score**: Content safety

### Performance Metrics
- **Response Latency**: End-to-end time
- **Cache Hit Rate**: Cache efficiency
- **Token Usage**: LLM token consumption
- **Cost**: API costs per meeting

## Agent Evaluators

### Summarizer
- Coherence
- Completeness
- Accuracy
- Brevity

### Action Item
- Clarity
- Actionability
- Completeness
- Owner Assignment

### Decision
- Clarity
- Support
- Completeness

### Risk
- Severity Identification
- Mitigation Suggestions
- Likelihood Assessment

### QA
- Answer Accuracy
- Answer Completeness
- Citation Quality
- Answer Relevance

### Follow-up
- Promptness
- Relevance
- Completeness
- Owner Assignment

### Supervisor
- Coordination
- Resolution Rate
- Quality
- Efficiency

## Report Generation

Reports are automatically generated in the `evaluation_reports/` directory:

```
evaluation_reports/
└── {meeting_id}/
    ├── report.md    # Markdown report
    ├── report.json  # JSON benchmark data
    └── metrics.csv  # CSV metrics
```

### Report Contents

**Markdown Report:**
- Overall AI Score
- Agent evaluations
- Performance metrics
- Detailed breakdowns

**JSON Report:**
- Machine-readable format
- All metrics and scores
- Agent results

**CSV Report:**
- Key metrics only
- Easy to analyze in Excel

## Running Tests

```bash
# Run all tests
pytest backend/services/evaluation/tests/ -v

# Run specific test file
pytest backend/services/evaluation/tests/test_agents.py -v

# Run with coverage
pytest backend/services/evaluation/tests/ --cov=backend/services/evaluation -v
```

## Custom Evaluation

### Create Custom Evaluator

```python
from backend.services.evaluation import AgentEvaluator, EvaluationResult

class CustomEvaluator(AgentEvaluator):
    def __init__(self):
        super().__init__("Custom Agent")
    
    def evaluate(self, input_data, output_data, ground_truth=None):
        # Your custom logic
        score = 0.85
        
        return EvaluationResult(
            agent_name=self.agent_name,
            score=score,
            passed=score >= 0.7
        )
```

### Compare Prompt Versions

```python
from backend.services.evaluation import PromptBenchmark

benchmark = PromptBenchmark()
benchmark.add_version(PromptVersion(
    name="v1",
    template="Summary: {transcript}",
))
benchmark.add_version(PromptVersion(
    name="v2",
    template="Analyze: {transcript}",
))

comparison = benchmark.compare_versions()
report = benchmark.generate_comparison_report()
```

## Performance Dashboard

The framework includes performance tracking:

```python
from backend.services.evaluation import PerformanceTracker

tracker = PerformanceTracker()
tracker.measure("transcription", 150.5)
tracker.measure("embedding", 25.3)

stats = tracker.get_statistics()
# {'transcription': {'avg_ms': 150.5, 'min_ms': 150.5, 'max_ms': 150.5, 'count': 1}, ...}
```

## Best Practices

1. **Run evaluations on production-like data**
2. **Track metrics over time** for trend analysis
3. **Compare against baselines** for improvement tracking
4. **Generate reports regularly** for monitoring
5. **Use golden benchmarks** for regression testing

## Troubleshooting

### Common Issues

1. **Missing dependencies**: Install Phase 7 packages
2. **Empty results**: Check agent output format
3. **Low scores**: Review agent prompts and inputs

### Debug Mode

```python
import logging
logging.basicConfig(level=logging.DEBUG)
```

## Next Steps

- Integrate with CI/CD pipeline
- Set up automated reporting
- Create custom agent evaluators
- Add new benchmark datasets

## Support

For issues or questions:
1. Check the evaluation_reports/ directory
2. Review agent-specific metrics
3. Run tests to verify functionality