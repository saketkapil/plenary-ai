"""
evaluation/datasets/golden_meetings.py

Golden Benchmark Datasets for Phase 7.

Contains synthetic and real-world benchmark meetings for comprehensive evaluation.
Each meeting type targets specific evaluation scenarios.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import List, Dict, Any, Optional
from dataclasses import dataclass, field


@dataclass
class Speaker:
    """Speaker metadata."""
    speaker_id: str
    name: str
    role: str
    accent: Optional[str] = None


@dataclass
class TranscriptSegment:
    """Single transcript segment."""
    speaker_id: str
    text: str
    start_time: float
    end_time: float
    confidence: float = 1.0
    is_noisy: bool = False
    language: str = "en"


@dataclass
class BenchmarkMeeting:
    """Benchmark meeting for evaluation."""
    meeting_id: str
    title: str
    description: str
    meeting_type: str
    duration_seconds: float
    num_speakers: int
    transcript: List[TranscriptSegment]
    speakers: List[Speaker]
    expected_summary: str = ""
    expected_action_items: List[str] = field(default_factory=list)
    expected_decisions: List[str] = field(default_factory=list)
    expected_questions: List[str] = field(default_factory=list)
    metadata: Dict[str, Any] = field(default_factory=dict)


def create_short_meeting() -> BenchmarkMeeting:
    """Create a short (2-3 min) meeting with 2 speakers."""
    meeting_id = str(uuid.uuid4())[:8]
    return BenchmarkMeeting(
        meeting_id=meeting_id,
        title="Quick Standup",
        description="Short daily standup meeting",
        meeting_type="short",
        duration_seconds=180,
        num_speakers=2,
        speakers=[
            Speaker(speaker_id="SPK_001", name="Alice", role="Scrum Master"),
            Speaker(speaker_id="SPK_002", name="Bob", role="Developer"),
        ],
        transcript=[
            TranscriptSegment("SPK_001", "Good morning team. Alice here.", 0.0, 3.0),
            TranscriptSegment("SPK_002", "Hi Alice, Bob here.", 3.0, 6.0),
            TranscriptSegment("SPK_001", "What did you work on yesterday?", 6.0, 9.0),
            TranscriptSegment("SPK_002", "I finished the authentication API.", 9.0, 14.0),
            TranscriptSegment("SPK_001", "Any blockers?", 14.0, 16.0),
            TranscriptSegment("SPK_002", "Just need the design doc.", 16.0, 19.0),
            TranscriptSegment("SPK_001", "Okay, we'll share it today.", 19.0, 22.0),
            TranscriptSegment("SPK_002", "Great, thanks!", 22.0, 24.0),
        ],
        expected_summary="Daily standup where Bob reported finishing the authentication API and mentioned needing the design doc.",
        expected_action_items=["Share design document with Bob"],
        expected_decisions=[],
    )


def create_long_meeting() -> BenchmarkMeeting:
    """Create a long (45+ min) detailed meeting."""
    meeting_id = str(uuid.uuid4())[:8]
    segments = []
    base_time = 0.0
    
    # 45 minutes of meeting content (compressed transcript)
    script = [
        ("SPK_001", "Welcome everyone to the quarterly planning meeting.", 0.0, 5.0),
        ("SPK_002", "Thanks, Sarah. Let's review last quarter's results.", 5.0, 10.0),
        ("SPK_003", "We achieved 85% of our Q1 targets, which is solid.", 10.0, 16.0),
        ("SPK_001", "Excellent. Let's dive into the details.", 16.0, 20.0),
        ("SPK_004", "The engineering team delivered 12 major features.", 20.0, 26.0),
        ("SPK_005", "Customer satisfaction improved by 15% quarter-over-quarter.", 26.0, 33.0),
        ("SPK_002", "Marketing saw a 25% increase in lead generation.", 33.0, 39.0),
        ("SPK_003", "We need to focus on retention for Q2.", 39.0, 44.0),
        ("SPK_001", "Agreed. Let's move to Q2 goals.", 44.0, 48.0),
        ("SPK_004", "Target is 100% Q1 achievement in Q2.", 48.0, 54.0),
        ("SPK_005", "We'll prioritize user engagement features.", 54.0, 60.0),
        ("SPK_002", "Budget approval is needed for the new hiring.", 60.0, 66.0),
        ("SPK_003", "Finance team will review next week.", 66.0, 72.0),
        ("SPK_001", "Any other items?", 72.0, 74.0),
        ("SPK_004", "No more items from my side.", 74.0, 78.0),
        ("SPK_005", "Same here.", 78.0, 80.0),
        ("SPK_001", "Meeting adjourned. Thanks everyone!", 80.0, 85.0),
    ]
    
    for speaker_id, text, start, end in script:
        segments.append(TranscriptSegment(speaker_id, text, start, end))
    
    return BenchmarkMeeting(
        meeting_id=meeting_id,
        title="Q1 Planning & Q2 Goals",
        description="Quarterly planning meeting with detailed review",
        meeting_type="long",
        duration_seconds=5100,  # 85 minutes compressed
        num_speakers=5,
        speakers=[
            Speaker(speaker_id="SPK_001", name="Sarah", role="CEO"),
            Speaker(speaker_id="SPK_002", name="Michael", role="VP Engineering"),
            Speaker(speaker_id="SPK_003", name="Jessica", role="VP Marketing"),
            Speaker(speaker_id="SPK_004", name="David", role="CTO"),
            Speaker(speaker_id="SPK_005", name="Amanda", role="Head of Sales"),
        ],
        transcript=segments,
        expected_summary="Q1 results review with 85% target achievement. Q2 goals set at 100% Q1 level with focus on user engagement and hiring.",
        expected_action_items=["Budget approval for new hiring", "Finance review next week"],
        expected_decisions=["Prioritize user engagement features for Q2"],
    )


def create_noisy_meeting() -> BenchmarkMeeting:
    """Create a meeting with background noise and interruptions."""
    meeting_id = str(uuid.uuid4())[:8]
    return BenchmarkMeeting(
        meeting_id=meeting_id,
        title="Coffee Shop Call",
        description="Meeting recorded in noisy environment",
        meeting_type="noisy",
        duration_seconds=120,
        num_speakers=3,
        speakers=[
            Speaker(speaker_id="SPK_001", name="John", role="Engineer"),
            Speaker(speaker_id="SPK_002", name="Emma", role="Designer"),
            Speaker(speaker_id="SPK_003", name="Mike", role="Product"),
        ],
        transcript=[
            TranscriptSegment("SPK_001", "Can you hear me okay?", 0.0, 3.0, confidence=0.7),
            TranscriptSegment("SPK_002", "Yeah, but there's a lot of noise here.", 3.0, 8.0, confidence=0.6),
            TranscriptSegment("SPK_003", "Sorry, what was that? I missed it.", 8.0, 12.0, confidence=0.5),
            TranscriptSegment("SPK_001", "I said the coffee shop is busy today.", 12.0, 18.0, confidence=0.8),
            TranscriptSegment("SPK_002", "We need to move this call to a quieter place.", 18.0, 24.0, confidence=0.7),
            TranscriptSegment("SPK_003", "Let's reschedule for tomorrow morning.", 24.0, 30.0, confidence=0.6),
            TranscriptSegment("SPK_001", "Good idea, morning works for me.", 30.0, 35.0, confidence=0.9),
            TranscriptSegment("SPK_002", "Same here, see you then!", 35.0, 40.0, confidence=0.8),
            TranscriptSegment("SPK_003", "Perfect, talk tomorrow!", 40.0, 45.0, confidence=0.9),
        ],
        expected_summary="Group decided to reschedule the meeting to tomorrow morning due to noise issues at the coffee shop.",
        expected_action_items=["Reschedule meeting to tomorrow morning"],
        expected_decisions=[],
    )


def create_technical_meeting() -> BenchmarkMeeting:
    """Create a technical deep-dive meeting with specialized terminology."""
    meeting_id = str(uuid.uuid4())[:8]
    return BenchmarkMeeting(
        meeting_id=meeting_id,
        title="Kubernetes Migration Planning",
        description="Technical deep-dive on container orchestration",
        meeting_type="technical",
        duration_seconds=300,
        num_speakers=4,
        speakers=[
            Speaker(speaker_id="SPK_001", name="DevOps Lead", role="DevOps"),
            Speaker(speaker_id="SPK_002", name="SRE", role="SRE"),
            Speaker(speaker_id="SPK_003", name="Backend Engineer", role="Backend"),
            Speaker(speaker_id="SPK_004", name="Platform Engineer", role="Platform"),
        ],
        transcript=[
            TranscriptSegment("SPK_001", "Let's discuss the Kubernetes migration strategy.", 0.0, 6.0),
            TranscriptSegment("SPK_002", "We need to consider the cluster autoscaling parameters first.", 6.0, 14.0),
            TranscriptSegment("SPK_003", "What about the service mesh implementation?", 14.0, 20.0),
            TranscriptSegment("SPK_004", "Istio is the obvious choice for mTLS and observability.", 20.0, 28.0),
            TranscriptSegment("SPK_001", "Agreed. Now let's talk about persistent volumes.", 28.0, 35.0),
            TranscriptSegment("SPK_002", "We'll use EBS with the gp3 storage class for cost efficiency.", 35.0, 44.0),
            TranscriptSegment("SPK_003", "What about the ingress controller?", 44.0, 50.0),
            TranscriptSegment("SPK_004", "Traefik with Let's Encrypt for automatic TLS.", 50.0, 58.0),
            TranscriptSegment("SPK_001", "Good. And the CI/CD pipeline integration?", 58.0, 65.0),
            TranscriptSegment("SPK_002", "ArgoCD for GitOps and Tekton for CI builds.", 65.0, 74.0),
            TranscriptSegment("SPK_003", "We'll need to update the deployment manifests.", 74.0, 82.0),
            TranscriptSegment("SPK_004", "I'll create a migration checklist and runbooks.", 82.0, 90.0),
        ],
        expected_summary="Kubernetes migration planned with Istio service mesh, EBS gp3 storage, Traefik ingress, and ArgoCD/Tekton CI/CD integration.",
        expected_action_items=["Create migration checklist and runbooks", "Update deployment manifests"],
        expected_decisions=["Use Istio for service mesh", "Use EBS gp3 storage", "Use Traefik for ingress", "Use ArgoCD for GitOps", "Use Tekton for CI"],
    )


def create_business_meeting() -> BenchmarkMeeting:
    """Create a business-focused meeting with financial metrics."""
    meeting_id = str(uuid.uuid4())[:8]
    return BenchmarkMeeting(
        meeting_id=meeting_id,
        title="Board Meeting - Q3 Review",
        description="Quarterly board meeting with financial review",
        meeting_type="business",
        duration_seconds=3600,  # 1 hour
        num_speakers=6,
        speakers=[
            Speaker(speaker_id="SPK_001", name="CEO", role="Executive"),
            Speaker(speaker_id="SPK_002", name="CFO", role="Finance"),
            Speaker(speaker_id="SPK_003", name="COO", role="Operations"),
            Speaker(speaker_id="SPK_004", name="Chairman", role="Board"),
            Speaker(speaker_id="SPK_005", name="Board Member", role="Board"),
            Speaker(speaker_id="SPK_006", name="VP Sales", role="Sales"),
        ],
        transcript=[
            TranscriptSegment("SPK_001", "Welcome everyone to the Q3 board meeting.", 0.0, 8.0),
            TranscriptSegment("SPK_002", "Revenue came in at $2.3M, exceeding our $2M target.", 8.0, 18.0),
            TranscriptSegment("SPK_003", "Operational efficiency improved by 15% through automation.", 18.0, 28.0),
            TranscriptSegment("SPK_004", "That's excellent growth, Sarah.", 28.0, 35.0),
            TranscriptSegment("SPK_006", "Sales pipeline is now $15M, up 40% from Q2.", 35.0, 45.0),
            TranscriptSegment("SPK_002", "EBITDA margin expanded to 22%, driven by cost optimization.", 45.0, 56.0),
            TranscriptSegment("SPK_005", "What about cash burn?", 56.0, 62.0),
            TranscriptSegment("SPK_002", "We're at 4.5 months runway, which is healthy.", 62.0, 72.0),
            TranscriptSegment("SPK_001", "We're planning Series B in Q1 next year.", 72.0, 80.0),
            TranscriptSegment("SPK_004", "Good timing with market conditions.", 80.0, 86.0),
            TranscriptSegment("SPK_003", "Operations ready to scale to 2x current capacity.", 86.0, 96.0),
            TranscriptSegment("SPK_001", "Any other questions?", 96.0, 100.0),
            TranscriptSegment("SPK_005", "Looks great, thanks for the update.", 100.0, 108.0),
            TranscriptSegment("SPK_001", "Meeting adjourned. Thank you all.", 108.0, 115.0),
        ],
        expected_summary="Q3 financial review showing $2.3M revenue, 22% EBITDA margin, 4.5 months runway, and $15M sales pipeline. Series B planned for Q1.",
        expected_action_items=["Prepare Series B materials", "Scale operations to 2x capacity"],
        expected_decisions=["Proceed with Series B in Q1", "Target 2x operational capacity"],
    )


def create_multi_speaker_meeting() -> BenchmarkMeeting:
    """Create a meeting with many speakers (8+) and complex turn-taking."""
    meeting_id = str(uuid.uuid4())[:8]
    speakers = [
        Speaker(speaker_id="SPK_001", name="Moderator", role="Moderator"),
        Speaker(speaker_id="SPK_002", name="Alice", role="Team A"),
        Speaker(speaker_id="SPK_003", name="Bob", role="Team B"),
        Speaker(speaker_id="SPK_004", name="Charlie", role="Team A"),
        Speaker(speaker_id="SPK_005", name="Diana", role="Team C"),
        Speaker(speaker_id="SPK_006", name="Eve", role="Team B"),
        Speaker(speaker_id="SPK_007", name="Frank", role="Team A"),
        Speaker(speaker_id="SPK_008", name="Grace", role="Team C"),
    ]
    
    segments = []
    base_time = 0.0
    
    # Complex multi-turn conversation
    conversation = [
        ("SPK_001", "Welcome to the cross-team sync. Let's go around.", 0.0, 7.0),
        ("SPK_002", "Alice from Team A. We shipped the new dashboard.", 7.0, 14.0),
        ("SPK_004", "Charlie here. The dashboard performance is 40% faster.", 14.0, 22.0),
        ("SPK_006", "Bob from Team B. We integrated with the new API.", 22.0, 29.0),
        ("SPK_003", "Diana from Team C. We're building the mobile app.", 29.0, 36.0),
        ("SPK_007", "Frank here. Team A is working on analytics.", 36.0, 43.0),
        ("SPK_008", "Grace from Team C. We need the analytics data.", 43.0, 50.0),
        ("SPK_005", "Alice, can you share the API docs?", 50.0, 56.0),
        ("SPK_002", "Sure, I'll share them in Slack.", 56.0, 62.0),
        ("SPK_001", "Next item: timeline review.", 62.0, 68.0),
        ("SPK_003", "Team C delivery is delayed by 2 weeks.", 68.0, 74.0),
        ("SPK_006", "Team B is on track for next Friday.", 74.0, 80.0),
        ("SPK_004", "Team A needs to coordinate with Team C.", 80.0, 86.0),
        ("SPK_001", "Action: Alice coordinate with Diana.", 86.0, 92.0),
        ("SPK_001", "Last item: blockers?", 92.0, 96.0),
        ("SPK_007", "We need more test environments.", 96.0, 102.0),
        ("SPK_001", "IT will set up 2 more environments.", 102.0, 108.0),
        ("SPK_001", "Thanks everyone, great sync!", 108.0, 115.0),
    ]
    
    for speaker_id, text, start, end in conversation:
        segments.append(TranscriptSegment(speaker_id, text, start, end))
    
    return BenchmarkMeeting(
        meeting_id=meeting_id,
        title="Cross-Team Sync - All Hands",
        description="Large multi-team meeting with 8 participants",
        meeting_type="multi_speaker",
        duration_seconds=115,
        num_speakers=8,
        speakers=speakers,
        transcript=segments,
        expected_summary="Cross-team sync with Team A shipping dashboard, Team B integrating API, Team C building mobile app. Coordinate between Alice and Diana needed. IT will add test environments.",
        expected_action_items=["Alice to coordinate with Diana", "IT to set up 2 more test environments"],
        expected_decisions=[],
    )


def create_ocr_heavy_meeting() -> BenchmarkMeeting:
    """Create a meeting with significant slide/document content (OCR scenarios)."""
    meeting_id = str(uuid.uuid4())[:8]
    return BenchmarkMeeting(
        meeting_id=meeting_id,
        title="Product Roadmap Review",
        description="Meeting with extensive slide presentation and document review",
        meeting_type="ocr_heavy",
        duration_seconds=240,
        num_speakers=4,
        speakers=[
            Speaker(speaker_id="SPK_001", name="Product Manager", role="PM"),
            Speaker(speaker_id="SPK_002", name="Design Lead", role="Design"),
            Speaker(speaker_id="SPK_003", name="Engineering Lead", role="Eng"),
            Speaker(speaker_id="SPK_004", name="Marketing Lead", role="Marketing"),
        ],
        transcript=[
            TranscriptSegment("SPK_001", "Opening the Q4 product roadmap deck.", 0.0, 5.0),
            TranscriptSegment("SPK_001", "Slide 3: Our 2024 goals. Growth, retention, expansion.", 5.0, 12.0),
            TranscriptSegment("SPK_002", "Slide 5: New feature concept. The dark mode UI.", 12.0, 19.0),
            TranscriptSegment("SPK_003", "Technical feasibility: we need to refactor the theme engine.", 19.0, 28.0),
            TranscriptSegment("SPK_001", "Slide 8: Q4 quarterly targets. 10K MAU growth.", 28.0, 35.0),
            TranscriptSegment("SPK_004", "Marketing plan: influencer campaign for launch.", 35.0, 43.0),
            TranscriptSegment("SPK_002", "Slide 12: User flow diagrams for onboarding.", 43.0, 50.0),
            TranscriptSegment("SPK_003", "Engineering impact: 3 weeks dev, 1 week QA.", 50.0, 58.0),
            TranscriptSegment("SPK_001", "Slide 15: Competitor analysis. Feature gap analysis.", 58.0, 66.0),
            TranscriptSegment("SPK_004", "We're 3 months behind on social features.", 66.0, 73.0),
            TranscriptSegment("SPK_002", "Slide 18: Wireframe review. Feedback: simplify.", 73.0, 80.0),
            TranscriptSegment("SPK_003", "Technical debt: need to upgrade React version.", 80.0, 88.0),
            TranscriptSegment("SPK_001", "Slide 21: Budget approval required.", 88.0, 95.0),
            TranscriptSegment("SPK_004", "Marketing budget: $50K for launch campaign.", 95.0, 102.0),
            TranscriptSegment("SPK_001", "Slide 24: Timeline. Launch date Nov 15.", 102.0, 110.0),
            TranscriptSegment("SPK_003", "Engineering timeline looks achievable.", 110.0, 116.0),
            TranscriptSegment("SPK_001", "Slide 27: Final questions?", 116.0, 120.0),
        ],
        expected_summary="Q4 product roadmap with dark mode UI, 10K MAU growth target, influencer marketing campaign. 3 weeks dev for dark mode. Launch Nov 15.",
        expected_action_items=["Refactor theme engine for dark mode", "Upgrade React version", "Set up 2 more test environments"],
        expected_decisions=["Approve Q4 roadmap", "Launch Nov 15", "Marketing budget $50K"],
    )


def create_mixed_language_meeting() -> BenchmarkMeeting:
    """Create a meeting with mixed language content (English + other language)."""
    meeting_id = str(uuid.uuid4())[:8]
    return BenchmarkMeeting(
        meeting_id=meeting_id,
        title="International Team Sync",
        description="Meeting with participants speaking English, Spanish, and French",
        meeting_type="mixed_language",
        duration_seconds=180,
        num_speakers=5,
        speakers=[
            Speaker(speaker_id="SPK_001", name="Maria", role=" LATAM", accent="Spanish"),
            Speaker(speaker_id="SPK_002", name="John", role="US", accent="English"),
            Speaker(speaker_id="SPK_003", name="Sophie", role="France", accent="French"),
            Speaker(speaker_id="SPK_004", name="Carlos", role="LATAM", accent="Spanish"),
            Speaker(speaker_id="SPK_005", name="Emily", role="US", accent="English"),
        ],
        transcript=[
            TranscriptSegment("SPK_001", "Hola a todos. Good morning team.", 0.0, 5.0, language="es"),
            TranscriptSegment("SPK_002", "Morning Maria! How are you?", 5.0, 9.0),
            TranscriptSegment("SPK_001", "Muy bien, gracias. I have update on project.", 9.0, 16.0, language="es"),
            TranscriptSegment("SPK_003", "Bonjour. Sophie here. What is the status?", 16.0, 22.0, language="fr"),
            TranscriptSegment("SPK_004", "Hola Sophie. El proyecto is advancing well.", 22.0, 29.0, language="es"),
            TranscriptSegment("SPK_002", "Can someone summarize in English?", 29.0, 34.0),
            TranscriptSegment("SPK_005", "Sure. Project is progressing well.", 34.0, 39.0),
            TranscriptSegment("SPK_001", "Thank you Emily. We target deadline.", 39.0, 46.0, language="es"),
            TranscriptSegment("SPK_003", "D'accord. When is deadline?", 46.0, 52.0, language="fr"),
            TranscriptSegment("SPK_004", "Deadline is October 31st. November 1st.", 52.0, 59.0, language="es"),
            TranscriptSegment("SPK_002", "Got it. One month to go!", 59.0, 64.0),
            TranscriptSegment("SPK_005", "Do we need more resources?", 64.0, 69.0),
            TranscriptSegment("SPK_001", "No, we are on track. Gracias!", 69.0, 75.0, language="es"),
            TranscriptSegment("SPK_003", "Excellent. Bonne journ-e e a tous!", 75.0, 81.0, language="fr"),
            TranscriptSegment("SPK_004", "Igualmente! Saludos a todos.", 81.0, 86.0, language="es"),
        ],
        expected_summary="International sync with Spanish, French, and English participants. Project advancing well with deadline October 31st. Team confident on schedule.",
        expected_action_items=[],
        expected_decisions=[],
    )


def get_all_benchmarks() -> List[BenchmarkMeeting]:
    """Get all benchmark meetings."""
    return [
        create_short_meeting(),
        create_long_meeting(),
        create_noisy_meeting(),
        create_technical_meeting(),
        create_business_meeting(),
        create_multi_speaker_meeting(),
        create_ocr_heavy_meeting(),
        create_mixed_language_meeting(),
    ]


__all__ = [
    "BenchmarkMeeting",
    "Speaker",
    "TranscriptSegment",
    "create_short_meeting",
    "create_long_meeting",
    "create_noisy_meeting",
    "create_technical_meeting",
    "create_business_meeting",
    "create_multi_speaker_meeting",
    "create_ocr_heavy_meeting",
    "create_mixed_language_meeting",
    "get_all_benchmarks",
]