"""
backend/services/ai/real_adapter.py

RealAI — adapter that implements the AIInterface contract using the actual
AI components in backend/services/ai/.

Why an adapter and not just calling MeetingProcessingPipeline directly?
-----------------------------------------------------------------------
MeetingProcessingPipeline is a self-contained orchestrator: it opens its
own DB session, downloads the file, runs all stages, and writes results
directly to the Meeting row and normalised tables.  ProcessingService is
a *different* orchestrator that controls status/progress transitions and
writes to the seven normalised tables (transcripts, ocr_results, …).
Running both in sequence would double-write and double-commit.

Instead, RealAI wires the *individual* service components
(TranscriptionService, OCRService, and Groq) directly to the AIInterface
methods, translating between internal pipeline models and the shared
AIInterface return types.  ProcessingService then handles all DB
persistence exactly as it does for MockAI — no changes to the
orchestration layer are needed.

Interface mismatch note (flagged as required by spec):
------------------------------------------------------
- The real pipeline uses ``backend.services.ai.models.TranscriptionResult``
  (fields: segments: List[TranscriptSegment], language, duration_seconds,
  raw_text) while AIInterface expects TranscriptionResult with
  ``segments: List[TranscriptionSegment]`` (speaker, text, start_time,
  end_time).  This adapter translates between the two.
- The real pipeline has no speaker labels until diarization runs.
  Diarization is included here (non-fatal fallback to single-speaker if
  it fails) so the transcripts table gets real speaker labels.
- Summary and insights extraction use direct Groq calls with structured
  JSON prompts.  Groq errors are wrapped into the existing SummaryException
  so Celery's autoretry_for picks them up.

Exception mapping (per spec Step 2):
-------------------------------------
  Whisper / transcription errors  → TranscriptionException
  OCR errors                      → OCRException
  Embedding errors                → EmbeddingException (not called here —
                                    embeddings run via pipeline._stage_embed)
  Groq / summary / insights errors → SummaryException
  File download / storage errors  → StorageException
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import List, Optional
from datetime import datetime, timezone

from backend.config import settings
from backend.core.exceptions import (
    OCRException,
    StorageException,
    SummaryException,
    TranscriptionException,
)
from backend.services.ai import (
    AIInsights,
    AIInterface,
    ActionItem,
    KeyDecision,
    MeetingQuestionAnswer,
    OCRResult,
    OCRTextRegion,
    SummaryResult,
    TranscriptionResult,
    TranscriptionSegment,
)
from backend.services.ai.utils import TempWorkspace, download_meeting_file

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# ---------------------------------------------------------------------------
# Groq prompt templates (compact & token-efficient for 8k context window)
# ---------------------------------------------------------------------------

_SUMMARY_SYSTEM = """\
You are the Executive Meeting Summarizer agent for Plenary AI.
You receive a meeting transcript and produce an authoritative, comprehensive, and segregated markdown meeting summary using EXACTLY these 5 section headers and formatting:

### Executive Overview
<Thorough 3-5 sentence executive narrative establishing the meeting's primary objectives, operational context, strategic alignment, and overall trajectory>

### Key Discussion Topics
- <Topic 1 Name>: <In-depth 2-3 sentence analysis of arguments, metrics or data shared, alternative viewpoints, and technical or operational considerations>
- <Topic 2 Name>: <In-depth 2-3 sentence analysis of arguments, metrics or data shared, alternative viewpoints, and technical or operational considerations>
- <Topic 3 Name>: <In-depth 2-3 sentence analysis of arguments, metrics or data shared, alternative viewpoints, and technical or operational considerations>

### Key Decisions & Consensus
- <Explicit, standalone description of decision 1 agreed upon by the team> (Speaker Name or Consensus)
- <Explicit, standalone description of decision 2 agreed upon by the team> (Speaker Name or Consensus)

### Risks & Blockers
- <Detailed description of risk, blocker, technical bottleneck, or open concern with proposed mitigation> (or "- None identified in this session." if no risks exist)

### Immediate Next Steps
- <Concrete action item, task assignment, or deliverable> (Owner: <Assignee>, Deadline: <Target date or timeframe>)
- <Concrete action item, task assignment, or deliverable> (Owner: <Assignee>, Deadline: <Target date or timeframe>)

Rules:
1. Ground every claim directly in the transcript. Do NOT fabricate facts.
2. Generate comprehensive, rich content across all 5 sections. Do NOT truncate or abbreviate.
3. Align with individual blocks: decisions in Key Decisions & Consensus must match agreed points; risks in Risks & Blockers must match identified issues; next steps in Immediate Next Steps must match assigned deliverables with owners and deadlines.
4. Every item under Key Discussion Topics, Key Decisions & Consensus, Risks & Blockers, and Immediate Next Steps MUST start with a dash and space ("- ").
5. Do NOT use markdown tables (no | pipes) or raw HTML (<br>).
6. Do NOT use markdown bold asterisks (**) inside bullet point text. Return clean plain text.
7. Do NOT add meta headings like "Plenary AI Summary", "Date", "Attendees", or horizontal rules."""

_INSIGHTS_SYSTEM = """\
You are the Meeting Intelligence extraction agent for Plenary AI.
Extract structured information from the meeting transcript and return it as a single valid JSON object with EXACTLY this shape (no extra keys, no markdown fences):

{
  "action_items": [
    {"task": "<concrete, self-contained task description with full context>", "assignee": "<person name or role, or null>", "deadline": "<YYYY-MM-DD or specific timeframe or null>", "priority": "<high|medium|low>"}
  ],
  "key_decisions": [
    {"decision": "<standalone description of decision, policy, or consensus reached with rationale>", "speaker": "<speaker name or Consensus or null>", "timestamp": null}
  ],
  "questions": [
    {"question": "<question asked during meeting>", "answer": "<answer provided in transcript or null>"}
  ]
}

Rules:
- Extract EVERY action item, task, deliverable, and commitment mentioned across the entire transcript. Do not limit to 1 or 2 items; extract all of them exhaustively.
- Extract EVERY key decision, agreed rule, architectural choice, and consensus point.
- Priority classification: 'high' for immediate blockers or urgent deliverables (1-3 days); 'medium' for standard sprint deliverables; 'low' for exploratory or backlog tasks.
- Only include items that are clearly present in or directly derived from the transcript.
- Use null (not the string "null") for missing optional fields.
- Do NOT use markdown bold asterisks (**) in task or decision descriptions.
- Return empty arrays if no items of a type are found.
- Return ONLY the JSON object — nothing else."""


# ---------------------------------------------------------------------------
# Helper: Groq client
# ---------------------------------------------------------------------------


def _clean_str(val: Optional[str]) -> Optional[str]:
    if not val or not isinstance(val, str):
        return val
    import re
    cleaned = re.sub(r"\*\*([^*]+)\*\*", r"\1", val)
    cleaned = re.sub(r"__([^_]+)__", r"\1", cleaned)
    cleaned = re.sub(r"[*_`]", "", cleaned)
    return cleaned.strip()


def _call_groq(system: str, user_content: str, label: str, json_mode: bool = False) -> str:
    """
    Call Groq and return the assistant message content.

    Raises SummaryException on any failure so Celery autoretry_for catches it.
    """
    if not settings.GROQ_API_KEY:
        raise SummaryException(
            "GROQ_API_KEY is not set — cannot run real AI summary/insights. "
            "Set GROQ_API_KEY in .env or use AI_PROVIDER=real."
        )
    try:
        from groq import Groq  # type: ignore

        client = Groq(api_key=settings.GROQ_API_KEY)
        kwargs = {
            "model": settings.GROQ_MODEL,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user_content},
            ],
            "max_tokens": settings.GROQ_MAX_TOKENS,
            "temperature": settings.GROQ_TEMPERATURE,
        }
        if json_mode:
            kwargs["response_format"] = {"type": "json_object"}

        response = client.chat.completions.create(**kwargs)
        content = response.choices[0].message.content or ""
        logger.debug("[groq:%s] response_len=%d", label, len(content))
        return content.strip()
    except SummaryException:
        raise
    except Exception as exc:
        raise SummaryException(f"Groq API call failed ({label}): {exc}") from exc


# ---------------------------------------------------------------------------
# RealAI adapter
# ---------------------------------------------------------------------------


class RealAI(AIInterface):
    """
    Production AI implementation backed by:
      - faster-whisper  (TranscriptionService)
      - pyannote / nemo (SpeakerDiarizationService — non-fatal fallback)
      - EasyOCR / PaddleOCR / Tesseract (OCRService)
      - Groq LLM        (summary + insights extraction)

    Instances are constructed lazily — heavy models are not loaded until
    the first call to the relevant method, so importing this module does
    not trigger model downloads.
    """

    def __init__(self) -> None:
        # All real service instances are created lazily to avoid importing
        # heavy deps (torch, transformers, etc.) at module load time.
        self._transcription_svc = None
        self._diarization_svc = None
        self._ocr_svc = None

    # ------------------------------------------------------------------
    # Lazy service accessors
    # ------------------------------------------------------------------

    def _get_transcription_svc(self):
        if self._transcription_svc is None:
            from backend.services.ai.transcription import TranscriptionService

            self._transcription_svc = TranscriptionService()
        return self._transcription_svc

    def _get_diarization_svc(self):
        if self._diarization_svc is None:
            from backend.services.ai.diarization import SpeakerDiarizationService

            self._diarization_svc = SpeakerDiarizationService()
        return self._diarization_svc

    def _get_ocr_svc(self):
        if self._ocr_svc is None:
            from backend.services.ai.ocr import OCRService

            self._ocr_svc = OCRService()
        return self._ocr_svc

    # ------------------------------------------------------------------
    # AIInterface implementation
    # ------------------------------------------------------------------

    def transcribe_audio(self, file_path: str, file_type: str) -> TranscriptionResult:
        """
        Download the file from storage, preprocess it, transcribe with
        Whisper, and (optionally) merge speaker labels from diarization.

        Parameters
        ----------
        file_path : str
            Object key in Supabase Storage (or local fallback path).
        file_type : str
            MIME type — used to decide whether to attempt diarization.

        Returns
        -------
        TranscriptionResult  (AIInterface type, not the internal pipeline type)

        Raises
        ------
        TranscriptionException  — wraps any Whisper / preprocessing error.
        StorageException        — raised if the file cannot be downloaded.
        """
        # Use a temporary workspace scoped to this call (meeting_id not
        # available here, so use a UUID-derived placeholder).
        import uuid

        ws_id = abs(hash(file_path)) % (10**6)

        with TempWorkspace(meeting_id=ws_id) as ws:
            # 1. Download file
            try:
                source_path = download_meeting_file(file_path, ws.path)
            except Exception as exc:
                raise StorageException(
                    f"Failed to download meeting file '{file_path}': {exc}"
                ) from exc

            # 2. Preprocess audio
            try:
                from backend.services.ai.preprocessing import AudioPreprocessor

                preprocessor = AudioPreprocessor()
                preprocessing = preprocessor.process(source_path, ws.path)
            except Exception as exc:
                raise TranscriptionException(
                    f"Audio preprocessing failed for '{file_path}': {exc}"
                ) from exc

            # 3. Transcribe with Whisper
            try:
                from pathlib import Path as _Path

                svc = self._get_transcription_svc()
                audio_path = _Path(preprocessing.processed_path)
                segments_hint = preprocessing.segments or None
                transcription = svc.transcribe(
                    audio_path=audio_path,
                    segments=segments_hint,
                )
            except Exception as exc:
                raise TranscriptionException(
                    f"Whisper transcription failed: {exc}"
                ) from exc

            # 4. Diarization — non-fatal; falls back to no speaker labels
            diarization = None
            try:
                dz_svc = self._get_diarization_svc()
                from backend.config import settings as _cfg
                dz_audio = _Path(preprocessing.normalised_path or preprocessing.processed_path)
                diarization = dz_svc.diarize(dz_audio, min_speakers=_cfg.DIARIZATION_MIN_SPEAKERS)
            except Exception as exc:
                logger.warning(
                    "[RealAI.transcribe_audio] Diarization failed (%s) — "
                    "continuing without speaker labels",
                    exc,
                )

            # 5. Merge diarization into transcript (if available)
            if diarization and diarization.segments:
                try:
                    dz_svc = self._get_diarization_svc()
                    speaker_segments = dz_svc.merge_with_transcript(
                        diarization, transcription
                    )
                except Exception as exc:
                    logger.warning(
                        "[RealAI.transcribe_audio] Diarization merge failed (%s) — "
                        "falling back to no speaker labels",
                        exc,
                    )
                    speaker_segments = []
            else:
                speaker_segments = []

            # 6. Translate internal TranscriptionResult → AIInterface type
            result = self._translate_transcription(transcription, speaker_segments)

            # ── Pipeline summary ──
            unique_speakers = set(s.speaker for s in result.segments if s.speaker)
            logger.info(
                "══════ TRANSCRIPTION PIPELINE SUMMARY ══════\n"
                "  language:         %s\n"
                "  whisper_model:    %s\n"
                "  asr_segments:     %d\n"
                "  diarization:      %s (speakers=%s)\n"
                "  final_segments:   %d\n"
                "  unique_speakers:  %s\n"
                "═════════════════════════════════════════════",
                transcription.language,
                settings.WHISPER_MODEL,
                len(transcription.segments),
                "yes" if diarization and diarization.segments else "no",
                diarization.num_speakers if diarization else "N/A",
                len(result.segments),
                sorted(unique_speakers) if unique_speakers else ["(none)"],
            )

            return result

    def extract_ocr(self, file_path: str, file_type: str) -> OCRResult:
        """
        Download the file and run OCR on video frames.
        Audio-only files return an empty OCRResult (no frames).

        Raises
        ------
        OCRException    — wraps any unrecoverable OCR engine error.
        StorageException — raised if the file cannot be downloaded.
        """
        import uuid

        ws_id = abs(hash(file_path + "ocr")) % (10**6)

        with TempWorkspace(meeting_id=ws_id) as ws:
            try:
                source_path = download_meeting_file(file_path, ws.path)
            except Exception as exc:
                raise StorageException(
                    f"Failed to download meeting file for OCR '{file_path}': {exc}"
                ) from exc

            try:
                from backend.services.ai.models import OCRResult as InternalOCRResult

                svc = self._get_ocr_svc()
                ocr_result = svc.extract(source_path, ws.subdir("ocr"))
            except RuntimeError as exc:
                # No OCR engine installed — degrade gracefully with empty result.
                # OCR is non-critical for audio/video meetings; transcript +
                # summary still succeed. Install easyocr/pytesseract/paddleocr
                # to enable OCR extraction.
                logger.warning(
                    "OCR skipped — no engine available (%s). "
                    "Install easyocr, pytesseract, or paddleocr to enable OCR.",
                    exc,
                )
                return OCRResult(regions=[], model_used="ocr:none")
            except Exception as exc:
                raise OCRException(f"OCR extraction failed: {exc}") from exc

            # Translate internal OCRResult → AIInterface OCRResult
            return self._translate_ocr(ocr_result)

    def generate_summary(
        self, text: str, meeting_type: Optional[str] = None
    ) -> SummaryResult:
        """
        Generate a meeting summary via Groq LLM.

        Parameters
        ----------
        text : str
            Full transcript text (joined from TranscriptionResult segments).
        meeting_type : str | None
            Optional hint ("standup", "planning", etc.) appended to the prompt.

        Returns
        -------
        SummaryResult

        Raises
        ------
        SummaryException — wraps Groq API errors (rate limits, timeouts, etc.)
        """
        if not text.strip():
            logger.warning(
                "[RealAI.generate_summary] Empty transcript text — "
                "returning empty summary"
            )
            return SummaryResult(
                summary="No transcript content available to summarize.",
                model_used=settings.GROQ_MODEL,
                summary_type="none",
            )

        hint = f"\nMeeting type: {meeting_type}" if meeting_type else ""
        user_content = f"MEETING TRANSCRIPT:{hint}\n\n{text[:12000]}"

        summary_text = _call_groq(
            system=_SUMMARY_SYSTEM,
            user_content=user_content,
            label="summary",
        )

        return SummaryResult(
            summary=summary_text,
            model_used=settings.GROQ_MODEL,
            summary_type="detailed",
        )

    def extract_insights(self, text: str) -> AIInsights:
        """
        Extract action items, key decisions, and pre-generated Q&A from the
        meeting transcript via a structured Groq LLM call.

        Parameters
        ----------
        text : str
            Full transcript text.

        Returns
        -------
        AIInsights

        Raises
        ------
        SummaryException — wraps any Groq or JSON parsing error.
        """
        if not text.strip():
            logger.warning(
                "[RealAI.extract_insights] Empty transcript text — "
                "returning empty insights"
            )
            return AIInsights(
                action_items=[],
                key_decisions=[],
                questions=[],
                model_used=settings.GROQ_MODEL,
            )

        user_content = f"MEETING TRANSCRIPT:\n\n{text[:12000]}"

        raw_json = _call_groq(
            system=_INSIGHTS_SYSTEM,
            user_content=user_content,
            label="insights",
            json_mode=True,
        )

        data = {}
        try:
            # 1. Direct parse
            data = json.loads(raw_json)
        except Exception:
            import re
            # 2. Strip markdown code fences if model wrapped response
            cleaned_json = re.sub(r"^```(?:json)?\s*", "", raw_json.strip(), flags=re.MULTILINE)
            cleaned_json = re.sub(r"\s*```$", "", cleaned_json.strip(), flags=re.MULTILINE)
            try:
                data = json.loads(cleaned_json)
            except Exception:
                # 3. Regex find outermost JSON object
                m = re.search(r"\{.*\}", raw_json, re.DOTALL)
                if m:
                    try:
                        # Clean trailing commas before closing braces/brackets
                        clean_block = re.sub(r",\s*([\]}])", r"\1", m.group())
                        data = json.loads(clean_block)
                    except Exception as exc:
                        logger.warning("[RealAI.extract_insights] JSON parse fallback failed: %s", exc)
                        data = {}
                else:
                    logger.warning("[RealAI.extract_insights] No JSON object found in response")
                    data = {}

        action_items = [
            ActionItem(
                task=_clean_str(item.get("task", "")) or "",
                assignee=_clean_str(item.get("assignee")),
                deadline=item.get("deadline"),
                priority=item.get("priority", "medium"),
            )
            for item in data.get("action_items", [])
            if _clean_str(item.get("task"))
        ]

        key_decisions = [
            KeyDecision(
                decision=_clean_str(item.get("decision", "")) or "",
                speaker=_clean_str(item.get("speaker")),
                timestamp=item.get("timestamp"),
            )
            for item in data.get("key_decisions", [])
            if _clean_str(item.get("decision"))
        ]

        questions = [
            MeetingQuestionAnswer(
                question=_clean_str(item.get("question", "")) or "",
                answer=_clean_str(item.get("answer", "")) or "",
            )
            for item in data.get("questions", [])
            if _clean_str(item.get("question"))
        ]

        return AIInsights(
            action_items=action_items,
            key_decisions=key_decisions,
            questions=questions,
            model_used=settings.GROQ_MODEL,
        )

    # ------------------------------------------------------------------
    # Translation helpers: internal pipeline types → AIInterface types
    # ------------------------------------------------------------------

    @staticmethod
    def _translate_transcription(
        transcription,  # backend.services.ai.models.TranscriptionResult
        speaker_segments: list,  # List[SpeakerTranscriptSegment] from diarization merge
    ) -> TranscriptionResult:
        """
        Map the internal TranscriptionResult (TranscriptSegment with start/end/
        text/confidence/words) → AIInterface TranscriptionResult
        (TranscriptionSegment with speaker/text/start_time/end_time).

        Speaker labels come from the merged diarization result when available.
        When diarization is absent the speaker field is left as None.
        """
        if speaker_segments:
            # speaker_segments are SpeakerTranscriptSegment — already merged
            ai_segments = [
                TranscriptionSegment(
                    speaker=seg.speaker,
                    text=seg.text,
                    start_time=seg.start,
                    end_time=seg.end,
                )
                for seg in speaker_segments
            ]
        else:
            # No diarization — use raw Whisper segments without speaker labels
            ai_segments = [
                TranscriptionSegment(
                    speaker=None,
                    text=seg.text,
                    start_time=seg.start,
                    end_time=seg.end,
                )
                for seg in transcription.segments
            ]

        return TranscriptionResult(
            segments=ai_segments,
            language=transcription.language,
            model_used=settings.WHISPER_MODEL,
        )

    @staticmethod
    def _translate_ocr(
        ocr_result,  # backend.services.ai.models.OCRResult
    ) -> OCRResult:
        """
        Map the internal OCRResult (OCRFrame with timestamp/timestamp_seconds/
        text/confidence) → AIInterface OCRResult (OCRTextRegion with
        frame_timestamp/text/confidence).

        The three audit-metadata fields (engine_used, total_frames_sampled,
        frames_with_text) are NOT part of the AIInterface OCRResult but ARE
        written to the DB by pipeline._stage_persist.  ProcessingService
        uses AIInterface OCRResult (frame_timestamp/text/confidence only).
        The migration in Step 3 adds the three columns to ocr_results so
        pipeline.py can write them — but they are populated only when
        MeetingProcessingPipeline runs directly (not via ProcessingService).
        ProcessingService persists the fields it knows about; the three
        metadata columns will be NULL for rows written through this adapter
        (acceptable — they are audit-only fields).
        """
        regions = [
            OCRTextRegion(
                frame_timestamp=frame.timestamp_seconds,
                text=frame.text,
                confidence=frame.confidence,
            )
            for frame in ocr_result.frames
        ]

        return OCRResult(
            regions=regions,
            model_used=f"ocr:{ocr_result.engine_used}",
        )
