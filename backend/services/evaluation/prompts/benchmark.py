"""
evaluation/prompts/benchmark.py

Prompt Benchmarking System for Phase 7.
"""

from __future__ import annotations

from typing import Dict, Any, List
from dataclasses import dataclass, field


@dataclass
class PromptVersion:
    """Prompt version configuration."""
    name: str
    template: str
    parameters: Dict[str, Any] = field(default_factory=dict)
    description: str = ""


class PromptBenchmark:
    """Prompt benchmarking system."""
    
    def __init__(self):
        self.versions: Dict[str, PromptVersion] = {}
    
    def add_version(self, version: PromptVersion) -> None:
        """Add a prompt version."""
        self.versions[version.name] = version
    
    def get_version(self, name: str) -> PromptVersion:
        """Get a prompt version by name."""
        return self.versions[name]
    
    def compare_versions(self) -> Dict[str, Any]:
        """Compare all prompt versions."""
        comparison = {
            "versions": [],
            "differences": [],
        }
        
        version_names = list(self.versions.keys())
        
        if len(version_names) < 2:
            return comparison
        
        # Calculate word counts
        for name, version in self.versions.items():
            word_count = len(version.template.split())
            char_count = len(version.template)
            
            comparison["versions"].append({
                "name": name,
                "word_count": word_count,
                "char_count": char_count,
                "parameter_count": len(version.parameters),
            })
        
        # Find differences
        template_a = self.versions[version_names[0]].template
        template_b = self.versions[version_names[1]].template
        
        # Simple diff - find unique words
        words_a = set(template_a.lower().split())
        words_b = set(template_b.lower().split())
        
        unique_to_a = words_a - words_b
        unique_to_b = words_b - words_a
        
        comparison["differences"] = {
            "unique_to_a": list(unique_to_a)[:10],  # Top 10
            "unique_to_b": list(unique_to_b)[:10],
            "common_words": len(words_a & words_b),
        }
        
        return comparison
    
    def generate_comparison_report(self) -> str:
        """Generate comparison report."""
        comparison = self.compare_versions()
        
        lines = [
            "# Prompt Comparison Report",
            "",
        ]
        
        # Versions summary
        lines.append("## Versions")
        lines.append("")
        lines.append("| Version | Words | Chars | Parameters |")
        lines.append("|---------|-------|-------|------------|")
        
        for v in comparison["versions"]:
            lines.append(
                f"| {v['name']} | {v['word_count']} | "
                f"{v['char_count']} | {v['parameter_count']} |"
            )
        
        # Differences
        if comparison["differences"]:
            lines.append("")
            lines.append("## Key Differences")
            lines.append("")
            lines.append("### Unique to Version A")
            for word in comparison["differences"]["unique_to_a"][:5]:
                lines.append(f"- {word}")
            
            lines.append("")
            lines.append("### Unique to Version B")
            for word in comparison["differences"]["unique_to_b"][:5]:
                lines.append(f"- {word}")
        
        return "\n".join(lines)


# Predefined prompt versions
def create_default_prompts() -> PromptBenchmark:
    """Create default prompt versions for comparison."""
    benchmark = PromptBenchmark()
    
    benchmark.add_version(PromptVersion(
        name="Version 1",
        template="""You are an AI assistant helping with meeting analysis.
        Please analyze the meeting transcript and provide a summary.

        Transcript:
        {transcript}

        Summary:""",
        description="Original prompt template",
    ))
    
    benchmark.add_version(PromptVersion(
        name="Version 2",
        template="""Meeting Analysis Task:
        Analyze the following meeting transcript and generate a concise summary.

        {transcript}

        Requirements:
        - Highlight key decisions
        - Identify action items
        - Note important discussions

        Summary:""",
        description="Enhanced with specific requirements",
    ))
    
    benchmark.add_version(PromptVersion(
        name="Compressed",
        template="""{transcript}

        Concise summary:""",
        description="Minimal prompt for efficiency",
    ))
    
    benchmark.add_version(PromptVersion(
        name="Optimized",
        template="""Analyze meeting. Output JSON:
        {{"summary": "...", "decisions": [...], "actions": [...]}}

        Transcript:
        {transcript}""",
        description="Structured output format",
    ))
    
    return benchmark