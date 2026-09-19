"""
backend/services/ai/pipeline.py

MeetingProcessingPipeline — the top-level orchestrator.

Stages and DB status transitions
---------------------------------
UPLOADED
  ↓  (download + preprocessing)
PROCESSING        [progress=5]
  ↓  (Whisper transcription)
TRANSCRIBED       [progress=40]
  ↓  (speaker diarization)
DIARIZED          [progress=65]
  ↓  (OCR)
OCR_COMPLETE      [progress=80]
  ↓  (transcript cleaning + DB persist)
COMPLETED         [progress=85]   ← transcript + chunks saved
  ↓  (generate embeddings + store vectors)
EMBEDDING_COMPLETE [progress=100]

On any unrecoverable error:
FAILED  (error_message set)

Public API:
    pipeline = MeetingProcessingPipeline()
    result   = pipeline.process_meeting(meeting_id)

The pipeline creates its own DB session so it is safe to call from
FastAPI BackgroundTasks without inheriting the request-scoped session.

Phase 3 Module 3: semantic chunking wired after transcript persist.
Phase 3 Module 6: embedding generation wired after chunking.
"""

from __future__ import annotations

import logging
import traceback
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from sqlalchemy.orm import Session

from backend.config import settings
from backend.database.database import SessionLocal as _SessionLocal
import backend.database.database as _db_module
from backend.models.action_item import ActionItem
from backend.models.key_decision import KeyDecision
from backend.models.meeting import Meeting, MeetingStatus
from backend.models.meeting_chunk import EmbeddingStatus
from backend.models.meeting_question import MeetingQuestion
from backend.models.ocr_result import OCRResult as OCRResultModel
from backend.models.processing_log import ProcessingLog, LogLevel
from backend.models.summary import Summary
from backend.models.transcript import Transcript
from backend.services.ai.models import (
    CleanedParagraph,
    DiarizationResult,
    OCRResult as OCRResultService,
    PipelineResult,
    PreprocessingResult,
    TranscriptionResult,
)
from backend.services.ai.preprocessing import AudioPreprocessor
from backend.services.ai.transcription import TranscriptionService
from backend.services.ai.diarization import SpeakerDiarizationService
from backend.services.ai.ocr import OCRService
from backend.services.ai.transcript_processor import TranscriptProcessor
from backend.services.ai.chunking import ChunkRecord, SemanticChunker
from backend.services.ai.utils import (
    TempWorkspace,
    download_meeting_file,
    safe_json_dumps,
    timed_stage,
)
from backend.repositories.meeting_chunk_repository import MeetingChunkRepository

logger = logging.getLogger(__name__)


class PipelineError(Exception):
    """Raised when the pipeline encounters an unrecoverable error."""


class MeetingProcessingPipeline:
    """
    Orchestrates all AI processing stages for a single meeting.

    Non-critical stages (diarization, OCR, chunking, embeddings) catch
    their own errors and continue with degraded output so a transcription
    failure doesn't cause a complete loss.

    Critical stages (preprocessing, transcription) re-raise as
    PipelineError so the pipeline fails fast and marks the meeting FAILED.
    """

    def __init__(self) -> None:
        self._preprocessor = AudioPreprocessor()
        self._transcription = TranscriptionService()
        self._diarization = SpeakerDiarizationService()
        self._ocr = OCRService()
        self._processor = TranscriptProcessor()
        self._chunker = SemanticChunker.from_settings()
        self._chunk_repo = MeetingChunkRepository()

    # ------------------------------------------------------------------
    # Internal log helper — writes to processing_logs table
    # ------------------------------------------------------------------

    def _log(
        self,
        db: Session,
        meeting_id: int,
        stage: str,
        message: str,
        level: LogLevel = LogLevel.INFO,
    ) -> None:
        """Write a ProcessingLog row without committing — caller owns the tx."""
        try:
            db.add(ProcessingLog(
                meeting_id=meeting_id,
                stage=stage,
                message=message,
                log_level=level.value,
            ))
        except Exception:
            pass  # never block the pipeline over a log write

    # ------------------------------------------------------------------
    # Entry point
    # ------------------------------------------------------------------

    def process_meeting(self, meeting_id: int) -> Optional[PipelineResult]:
        """
        Run the full pipeline for *meeting_id*.

        Opens and closes its own DB session so this is safe to call from
        FastAPI BackgroundTasks or a Celery worker.
        """
        db: Session = _db_module.SessionLocal()
        try:
            return self._run(meeting_id, db)
        except PipelineError as exc:
            self._mark_failed(meeting_id, db, str(exc))
            logger.error("Pipeline FAILED for meeting %d: %s", meeting_id, exc)
            return None
        except Exception as exc:
            self._mark_failed(meeting_id, db, traceback.format_exc())
            logger.error(
                "Unexpected pipeline error for meeting %d:\n%s",
                meeting_id,
                traceback.format_exc(),
            )
            return None
        finally:
            db.close()

    # ------------------------------------------------------------------
    # Main pipeline flow
    # ------------------------------------------------------------------

    def _run(self, meeting_id: int, db: Session) -> PipelineResult:
        """Execute all stages in order, updating DB progress after each."""

        # ── 0. Load meeting ───────────────────────────────────────────
        meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
        if not meeting:
            raise PipelineError(f"Meeting {meeting_id} not found in database")
        if not meeting.file_key:
            raise PipelineError(
                f"Meeting {meeting_id} has no uploaded file (file_key is null)"
            )

        logger.info(
            "Pipeline started — meeting_id=%d  file_key=%s",
            meeting_id,
            meeting.file_key,
        )
        self._log(db, meeting_id, "pipeline", "Pipeline started")
        db.commit()

        # Ensure VRAM is completely clear before starting any pipeline stage
        import gc
        import torch
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

        with TempWorkspace(meeting_id) as ws:

            # PDF files don't have audio — skip audio stages
            is_pdf = (
                meeting.mime_type and meeting.mime_type.lower() == "application/pdf"
            )

            # ── 1. Download + preprocessing ───────────────────────────
            from backend.utils.events import publish_processing_event
            publish_processing_event(meeting_id, "PROCESSING", 5)
            self._update_status(
                meeting,
                db,
                status=MeetingStatus.PROCESSING,
                progress=5,
                started=True,
            )
            self._log(db, meeting_id, "preprocessing", "Downloading and preprocessing audio"); db.commit()
            source_path = self._stage_download(meeting.file_key, ws.path)
            preprocessing_result = self._stage_preprocess(source_path, ws.path)
            self._update_status(meeting, db, progress=10)
            self._log(db, meeting_id, "preprocessing", f"Preprocessing complete — duration={preprocessing_result.duration_seconds:.1f}s"); db.commit()

            # ── 2. Transcription (skip for PDF) ───────────────────────
            if is_pdf:
                from backend.services.ai.models import TranscriptionResult
                transcription_result = TranscriptionResult(
                    raw_text="",
                    language="unknown",
                    segments=[],
                    duration_seconds=0.0,
                )
            else:
                publish_processing_event(meeting_id, "TRANSCRIBING", 20)
                self._log(db, meeting_id, "transcription", "Transcribing audio with Whisper"); db.commit()
                transcription_result = self._stage_transcribe(
                    preprocessing_result, ws.path
                )
                self._log(db, meeting_id, "transcription",
                    f"Transcription complete — {len(transcription_result.segments)} segments, language={transcription_result.language}"); db.commit()
                self._update_status(meeting, db, status=MeetingStatus.TRANSCRIBED, progress=40)

            # Explicitly free VRAM from Whisper before Diarization
            self._transcription.unload_model()

            if is_pdf:
                from backend.services.ai.models import DiarizationResult
                diarization_result = DiarizationResult(segments=[], num_speakers=1)
            else:
                publish_processing_event(meeting_id, "DIARIZING", 45)
                exp_spk_info = f" (expected speakers: {meeting.expected_speakers})" if getattr(meeting, 'expected_speakers', None) else ""
                self._log(db, meeting_id, "diarization", f"Running speaker diarization{exp_spk_info}"); db.commit()
                diarize_audio_path = (
                    preprocessing_result.diarization_path
                    or preprocessing_result.normalised_path
                    or preprocessing_result.processed_path
                )
                diarization_result = self._stage_diarize(
                    diarize_audio_path,
                    min_speakers=settings.DIARIZATION_MIN_SPEAKERS,
                    expected_speakers=getattr(meeting, 'expected_speakers', None),
                )
                self._log(db, meeting_id, "diarization",
                    f"Diarization complete — {diarization_result.num_speakers} speaker(s), {len(diarization_result.segments)} turns"); db.commit()

            self._update_status(meeting, db, status=MeetingStatus.DIARIZED, progress=65)

            # Explicitly free VRAM from Pyannote before OCR and Embeddings
            self._diarization.unload_model()

            # ── 4. OCR ────────────────────────────────────────────────
            publish_processing_event(meeting_id, "OCR", 65)
            self._log(db, meeting_id, "ocr", "Running OCR on video frames"); db.commit()
            ocr_result = self._stage_ocr(source_path, ws.subdir("ocr"))
            self._log(db, meeting_id, "ocr",
                f"OCR complete — {len(ocr_result.frames)} frames with text (engine={ocr_result.engine_used})"); db.commit()
            self._update_status(meeting, db, status=MeetingStatus.OCR_COMPLETE, progress=80)

            # ── 5. Transcript cleaning ────────────────────────────────
            speaker_segments = self._diarization.merge_with_transcript(
                diarization_result, transcription_result
            )

            if not speaker_segments:
                logger.warning(
                    "[merge_transcript_diarization] Result is EMPTY for meeting %d. "
                    "Transcription segments=%d, diarization segments=%d. "
                    "Pipeline will continue with empty paragraphs.",
                    meeting_id,
                    len(transcription_result.segments),
                    len(diarization_result.segments),
                )

            processing_result = self._processor.process(speaker_segments)

            # ── 6. Persist transcript + mark COMPLETED ────────────────
            self._log(db, meeting_id, "persist", "Saving transcript to database"); db.commit()
            result = self._stage_persist(
                meeting=meeting,
                db=db,
                preprocessing=preprocessing_result,
                transcription=transcription_result,
                ocr=ocr_result,
                clean_transcript=processing_result.clean_text,
                speaker_paragraphs=[
                    p.model_dump() for p in processing_result.paragraphs
                ],
            )
            self._log(db, meeting_id, "persist",
                f"Transcript saved — {len(processing_result.paragraphs)} paragraphs, "
                f"{len(processing_result.clean_text)} chars"); db.commit()
            self._update_status(meeting, db, progress=85)

            # ── 7. Semantic chunking → save to meeting_chunks ─────────
            publish_processing_event(meeting_id, "CHUNKING", 86)
            self._log(db, meeting_id, "chunking", "Chunking transcript for vector search"); db.commit()
            chunk_records = self._stage_chunk(
                meeting_id=meeting_id,
                paragraphs=processing_result.paragraphs,
                db=db,
            )
            self._log(db, meeting_id, "chunking", f"Chunking complete — {len(chunk_records)} chunks saved"); db.commit()
            self._update_status(meeting, db, progress=88)

            # ── 8. Generate + store embeddings ────────────────────────
            publish_processing_event(meeting_id, "EMBEDDING", 90)
            self._log(db, meeting_id, "embeddings", f"Generating embeddings for {len(chunk_records)} chunks"); db.commit()
            self._stage_embed(
                meeting_id=meeting_id,
                chunks=chunk_records,
                db=db,
            )
            self._log(db, meeting_id, "embeddings", "Embeddings complete"); db.commit()
            self._update_status(meeting, db, progress=93)

            # ── 9. Multi-Agent Meeting Intelligence ───────────────────
            publish_processing_event(meeting_id, "INTELLIGENCE", 95)
            self._log(db, meeting_id, "intelligence", "Synthesizing multi-agent meeting intelligence"); db.commit()
            self._stage_intelligence(
                meeting_id=meeting_id,
                clean_transcript=processing_result.clean_text,
                db=db,
            )

            # ── 10. Final status ──────────────────────────────────────
            publish_processing_event(meeting_id, "COMPLETED", 100)
            self._update_status(
                meeting,
                db,
                status=MeetingStatus.COMPLETED,
                progress=100,
            )
            self._log(db, meeting_id, "pipeline",
                f"Pipeline complete — language={result.language}, "
                f"duration={result.duration:.1f}s, chunks={len(chunk_records)}"); db.commit()

        logger.info(
            "Pipeline COMPLETED — meeting_id=%d  duration=%.1fs  language=%s  chunks=%d",
            meeting_id,
            result.duration,
            result.language,
            len(chunk_records),
        )
        return result

    # ------------------------------------------------------------------
    # Stage methods
    # ------------------------------------------------------------------

    def _stage_download(self, file_key: str, work_dir: Path) -> Path:
        with timed_stage("download"):
            try:
                return download_meeting_file(file_key, work_dir)
            except Exception as exc:
                raise PipelineError(f"Failed to download '{file_key}': {exc}") from exc

    def _stage_preprocess(
        self, source_path: Path, work_dir: Path
    ) -> PreprocessingResult:
        with timed_stage("preprocessing"):
            try:
                return self._preprocessor.process(source_path, work_dir)
            except Exception as exc:
                raise PipelineError(f"Audio preprocessing failed: {exc}") from exc

    def _stage_transcribe(
        self,
        preprocessing: PreprocessingResult,
        work_dir: Path,
    ) -> TranscriptionResult:
        with timed_stage("transcription"):
            try:
                audio_path = Path(preprocessing.processed_path)
                segments = preprocessing.segments or None

                logger.info(
                    "[transcribe_stage] Audio path: %s, segments: %s, audio exists: %s",
                    audio_path,
                    len(segments) if segments else "None",
                    audio_path.exists(),
                )

                result = self._transcription.transcribe(
                    audio_path=audio_path,
                    segments=segments,
                )

                logger.info(
                    "[transcribe_stage] Result: %d segments, language=%s, duration=%.1fs, raw_text_len=%d",
                    len(result.segments),
                    result.language,
                    result.duration_seconds,
                    len(result.raw_text or ""),
                )

                return result
            except Exception as exc:
                logger.error("[transcribe_stage] Error: %s", exc, exc_info=True)
                raise PipelineError(f"Transcription failed: {exc}") from exc

    def _stage_diarize(
        self,
        audio_path: str,
        num_speakers: Optional[int] = None,
        min_speakers: Optional[int] = None,
        expected_speakers: Optional[int] = None,
    ) -> DiarizationResult:
        with timed_stage("diarization"):
            try:
                logger.info(
                    "[diarization_stage] Starting diarization on %s (num_speakers=%s, min_speakers=%s, expected_speakers=%s)",
                    audio_path,
                    num_speakers,
                    min_speakers,
                    expected_speakers,
                )
                result = self._diarization.diarize(
                    Path(audio_path),
                    num_speakers=num_speakers,
                    min_speakers=min_speakers,
                    expected_speakers=expected_speakers,
                )
                logger.info(
                    "[diarization_stage] Complete: %d speakers, %d segments",
                    result.num_speakers,
                    len(result.segments),
                )
                return result
            except Exception as exc:
                logger.warning(
                    "[diarization_stage] Failed (%s) — single-speaker fallback. Error: %s",
                    type(exc).__name__,
                    exc,
                    exc_info=True,
                )
                return DiarizationResult(segments=[], num_speakers=1)

    def _stage_ocr(self, source_path: Path, ocr_work_dir: Path) -> OCRResultService:
        with timed_stage("ocr"):
            try:
                return self._ocr.extract(source_path, ocr_work_dir)
            except Exception as exc:
                logger.warning("[ocr] Failed (%s) — skipping", exc)
                return OCRResultService(
                    frames=[],
                    engine_used="none",
                    total_frames_sampled=0,
                    frames_with_text=0,
                )

    def _stage_intelligence(
        self,
        meeting_id: int,
        clean_transcript: str,
        db: Session,
    ) -> None:
        """
        Synthesize full multi-agent meeting intelligence via LangGraph.
        Non-critical: errors log warnings and fall back to _stage_summarise so core
        transcripts and vector embeddings are always preserved.
        """
        with timed_stage("intelligence"):
            if not clean_transcript.strip():
                logger.warning(
                    "[intelligence] Empty transcript for meeting %d — skipping intelligence stages",
                    meeting_id,
                )
                return

            try:
                from backend.services.agents.orchestrator import run_meeting_intelligence
                from backend.services.agents.schemas import AgentCapability
                from backend.services.agents.persistence import persist_intelligence_result

                # Check meeting owner
                m = db.query(Meeting).filter(Meeting.id == meeting_id).first()
                user_id = getattr(m, "uploaded_by", None)

                requested_caps = [
                    AgentCapability.SUMMARIZER,
                    AgentCapability.ACTION_ITEM,
                    AgentCapability.DECISION,
                    AgentCapability.RISK,
                    AgentCapability.INSIGHTS,
                    AgentCapability.RECOMMENDATIONS,
                ]

                logger.info(
                    "[intelligence] Running full multi-agent intelligence for meeting %d...",
                    meeting_id,
                )
                result = run_meeting_intelligence(
                    meeting_id=meeting_id,
                    requested_caps=requested_caps,
                    db=db,
                    user_id=user_id,
                    include_timeline=True,
                    include_speaker_insights=True,
                    include_insights=True,
                    include_recommendations=True,
                )

                # Persist to Summary, ActionItem, KeyDecision, Meeting.description
                persist_intelligence_result(db, meeting_id, result)
                db.commit()

                actions_count = len(result.action_items.action_items) if result.action_items else 0
                decisions_count = len(result.decisions.decisions) if result.decisions else 0
                risks_count = len(result.risks.risks) if result.risks else 0

                logger.info(
                    "[intelligence] Multi-agent intelligence completed for meeting %d: %d actions, %d decisions, %d risks",
                    meeting_id, actions_count, decisions_count, risks_count,
                )
                self._log(
                    db,
                    meeting_id,
                    "intelligence",
                    f"Multi-agent intelligence completed — {actions_count} action items, "
                    f"{decisions_count} decisions, {risks_count} risks",
                )
                db.commit()

            except Exception as exc:
                logger.warning(
                    "[intelligence] Multi-agent intelligence failed for meeting %d: %s. "
                    "Falling back to standard summarisation...",
                    meeting_id, exc, exc_info=True,
                )
                self._log(
                    db,
                    meeting_id,
                    "intelligence",
                    f"Multi-agent intelligence failed ({exc}), running fallback summariser",
                    level=LogLevel.WARNING,
                )
                db.commit()
                # Graceful fallback to legacy summarisation
                try:
                    self._stage_summarise(
                        meeting_id=meeting_id,
                        clean_transcript=clean_transcript,
                        db=db,
                    )
                except Exception as fb_exc:
                    logger.warning("[intelligence] Fallback summariser also failed: %s", fb_exc)

    def _stage_summarise(
        self,
        meeting_id: int,
        clean_transcript: str,
        db: Session,
    ) -> None:
        """
        Call Groq to generate summary + insights and persist to normalised tables.

        Non-critical — a failure logs a warning and the pipeline continues so
        transcript + chunks are never lost due to an LLM API error.

        Writes to:
            summaries, action_items, key_decisions, meeting_questions
        """
        with timed_stage("summarise"):
            if not clean_transcript.strip():
                logger.warning(
                    "[summarise] Empty transcript for meeting %d — skipping LLM stages",
                    meeting_id,
                )
                return

            try:
                from datetime import datetime as _dt
                from backend.services.ai.real_adapter import RealAI

                ai = RealAI()

                # ── Wipe stale data before re-inserting (idempotent reprocess) ──
                db.query(Summary).filter(Summary.meeting_id == meeting_id).delete()
                db.query(ActionItem).filter(ActionItem.meeting_id == meeting_id).delete()
                db.query(KeyDecision).filter(KeyDecision.meeting_id == meeting_id).delete()
                db.query(MeetingQuestion).filter(MeetingQuestion.meeting_id == meeting_id).delete()
                db.flush()
                logger.info(
                    "[summarise] Cleared stale summary/insights rows for meeting %d",
                    meeting_id,
                )

                # ── Summary ────────────────────────────────────────────
                try:
                    summary_result = ai.generate_summary(clean_transcript)
                    db.add(Summary(
                        meeting_id=meeting_id,
                        summary=summary_result.summary,
                        model_used=summary_result.model_used,
                    ))
                    db.flush()
                    logger.info(
                        "[summarise] Summary saved for meeting %d (%d chars)",
                        meeting_id, len(summary_result.summary),
                    )
                except Exception as exc:
                    logger.warning(
                        "[summarise] Summary generation failed for meeting %d: %s",
                        meeting_id, exc,
                    )

                # ── Insights ───────────────────────────────────────────
                insights_action_count = 0
                insights_decision_count = 0
                insights_question_count = 0

                try:
                    import re

                    def _clean_markdown(val: Optional[str]) -> str:
                        if not val:
                            return ""
                        c = re.sub(r"\*\*([^*]+)\*\*", r"\1", val)
                        c = re.sub(r"__([^_]+)__", r"\1", c)
                        c = re.sub(r"[*_`]", "", c)
                        return c.strip()

                    insights = ai.extract_insights(clean_transcript)

                    for item in insights.action_items:
                        clean_task = _clean_markdown(item.task)
                        if not clean_task:
                            continue
                        deadline = None
                        if item.deadline:
                            try:
                                deadline = _dt.strptime(item.deadline, "%Y-%m-%d")
                            except (ValueError, TypeError):
                                pass
                        db.add(ActionItem(
                            meeting_id=meeting_id,
                            task=clean_task,
                            assignee=_clean_markdown(item.assignee) if item.assignee else None,
                            deadline=deadline,
                            status="open",
                        ))
                        insights_action_count += 1

                    for decision in insights.key_decisions:
                        clean_dec = _clean_markdown(decision.decision)
                        if not clean_dec:
                            continue
                        db.add(KeyDecision(
                            meeting_id=meeting_id,
                            decision=clean_dec,
                            speaker=_clean_markdown(decision.speaker) if decision.speaker else None,
                            timestamp=decision.timestamp,
                        ))
                        insights_decision_count += 1

                    for qa in insights.questions:
                        clean_q = _clean_markdown(qa.question)
                        clean_a = _clean_markdown(qa.answer)
                        if clean_q:
                            db.add(MeetingQuestion(
                                meeting_id=meeting_id,
                                question=clean_q,
                                answer=clean_a,
                            ))
                            insights_question_count += 1

                    db.flush()
                except Exception as exc:
                    logger.warning(
                        "[summarise] Insights extraction failed for meeting %d: %s",
                        meeting_id, exc,
                    )

                # ── Ensure all items from both insights and summary sections are captured ──
                try:
                    if summary_result and summary_result.summary:
                        import re
                        existing_tasks = {
                            a.task.lower()[:30]
                            for a in db.query(ActionItem).filter(ActionItem.meeting_id == meeting_id).all()
                        }
                        existing_decisions = {
                            d.decision.lower()[:30]
                            for d in db.query(KeyDecision).filter(KeyDecision.meeting_id == meeting_id).all()
                        }

                        lines = summary_result.summary.split("\n")
                        current_sec = ""
                        for l in lines:
                            l_str = l.strip()
                            if l_str.startswith("#"):
                                h_low = l_str.lower()
                                if "step" in h_low or "action" in h_low or "deliverable" in h_low:
                                    current_sec = "actions"
                                elif "decision" in h_low or "consensus" in h_low:
                                    current_sec = "decisions"
                                else:
                                    current_sec = ""
                                continue

                            if current_sec and (l_str.startswith("-") or l_str.startswith("*") or re.match(r"^\d+\.", l_str) or l_str.startswith("|")):
                                # Skip markdown table header lines or separator rows
                                if "|" in l_str and any(hdr in l_str.lower() for hdr in ["action |", "owner |", "deadline |", "task |", "decision |", "---"]):
                                    continue
                                item_text = re.sub(r"^[-*•\d+.]\s*", "", l_str).strip()
                                item_text = re.sub(r"\*\*([^*]+)\*\*", r"\1", item_text)
                                item_text = re.sub(r"[*_`]", "", item_text).strip()
                                item_text = item_text.strip("|").strip()
                                if item_text and "none identified" not in item_text.lower() and len(item_text) > 3 and not item_text.startswith("---"):
                                    item_key = item_text.lower()[:30]
                                    if current_sec == "actions" and item_key not in existing_tasks:
                                        db.add(ActionItem(
                                            meeting_id=meeting_id,
                                            task=item_text,
                                            assignee=None,
                                            status="open",
                                        ))
                                        existing_tasks.add(item_key)
                                        insights_action_count += 1
                                    elif current_sec == "decisions" and item_key not in existing_decisions:
                                        db.add(KeyDecision(
                                            meeting_id=meeting_id,
                                            decision=item_text,
                                        ))
                                        existing_decisions.add(item_key)
                                        insights_decision_count += 1
                        db.flush()
                except Exception as fb_exc:
                    logger.warning("[summarise] Supplemental parsing from summary failed: %s", fb_exc)

                db.commit()
                self._log(db, meeting_id, "summarise",
                    f"Summary and insights saved — "
                    f"{insights_action_count} action items, "
                    f"{insights_decision_count} decisions, "
                    f"{insights_question_count} questions")
                db.commit()

            except Exception as exc:
                logger.warning(
                    "[summarise] Stage failed for meeting %d: %s — "
                    "summary/insights will be missing but pipeline continues",
                    meeting_id, exc,
                )
                try:
                    db.rollback()
                except Exception:
                    pass

    def _stage_persist(
        self,
        meeting: Meeting,
        db: Session,
        preprocessing: PreprocessingResult,
        transcription: TranscriptionResult,
        ocr: OCRResultService,
        clean_transcript: str,
        speaker_paragraphs: list,
    ) -> PipelineResult:
        """
        Write transcript + OCR to the Meeting row and mark COMPLETED.

        Stores cleaned transcript as JSON in meeting.speaker_transcript for
        immutable audit trail (not normalized into separate table).
        """
        logger.info("[persist] Saving transcript for meeting %d", meeting.id)

        # Persist meeting fields (DB-20: validate text length limits)
        meeting.language = transcription.language
        meeting.duration = preprocessing.duration_seconds
        
        # Validate and truncate raw_transcript
        raw_text = transcription.raw_text or ""
        if len(raw_text) > settings.MAX_TRANSCRIPT_CHARS:
            logger.warning(
                "[persist] raw_transcript truncated from %d to %d chars",
                len(raw_text), settings.MAX_TRANSCRIPT_CHARS,
            )
            raw_text = raw_text[: settings.MAX_TRANSCRIPT_CHARS]
        meeting.raw_transcript = raw_text
        
        # Validate and truncate transcript
        if len(clean_transcript) > settings.MAX_TRANSCRIPT_CHARS:
            logger.warning(
                "[persist] transcript truncated from %d to %d chars",
                len(clean_transcript), settings.MAX_TRANSCRIPT_CHARS,
            )
            clean_transcript = clean_transcript[: settings.MAX_TRANSCRIPT_CHARS]
        meeting.transcript = clean_transcript
        
        meeting.speaker_transcript = safe_json_dumps(
            speaker_paragraphs
        )  # ← Use JSON utility
        meeting.status = MeetingStatus.COMPLETED.value
        meeting.progress = 85
        meeting.processing_completed_at = datetime.now(timezone.utc)

        db.commit()
        db.refresh(meeting)

        # Persist OCR frames — write audit metadata on the first frame only
        # Skip empty OCR text (DB-17 application-level validation)
        meeting.ocr_result_rows.clear()
        for idx, frame in enumerate(ocr.frames):
            # Skip frames with empty or whitespace-only text
            if not frame.text or not frame.text.strip():
                logger.debug(
                    "[persist] Skipping OCR frame %d for meeting %d: empty text",
                    idx, meeting.id,
                )
                continue

            meeting.ocr_result_rows.append(
                OCRResultModel(
                    meeting_id=meeting.id,
                    frame_timestamp=frame.timestamp_seconds,
                    text=frame.text,
                    confidence=frame.confidence,
                    engine_used=ocr.engine_used if idx == 0 else None,
                    total_frames_sampled=ocr.total_frames_sampled if idx == 0 else None,
                    frames_with_text=ocr.frames_with_text if idx == 0 else None,
                )
            )

        db.commit()

        # Persist speaker paragraphs to the normalized transcripts table
        # so GET /meetings/{id}/transcript returns individual segments.
        try:
            # Delete existing transcript rows first — single bulk DELETE
            # prevents duplicates on reprocessing or retries
            deleted = db.query(Transcript).filter(
                Transcript.meeting_id == meeting.id
            ).delete(synchronize_session=False)
            if deleted:
                logger.info(
                    "[persist] Deleted %d stale transcript rows for meeting %d",
                    deleted, meeting.id,
                )
            db.flush()

            for para in speaker_paragraphs:
                db.add(Transcript(
                    meeting_id=meeting.id,
                    speaker=para.get("speaker"),
                    text=para.get("paragraph") or para.get("text", ""),
                    start_time=para.get("start_seconds") if para.get("start_seconds") is not None else para.get("start_time"),
                    end_time=para.get("end_seconds") if para.get("end_seconds") is not None else para.get("end_time"),
                ))
            db.commit()
            logger.info(
                "[persist] Wrote %d transcript rows for meeting %d",
                len(speaker_paragraphs), meeting.id,
            )
        except Exception as exc:
            logger.warning(
                "[persist] Failed to write transcript rows for meeting %d: %s",
                meeting.id, exc,
            )
            try:
                db.rollback()
            except Exception:
                pass

        logger.info(
            "[persist] Completed — transcript=%d chars, paragraphs=%d, ocr_frames=%d",
            len(clean_transcript),
            len(speaker_paragraphs),
            len(ocr.frames),
        )

        return PipelineResult(
            meeting_id=meeting.id,
            duration=preprocessing.duration_seconds,
            language=transcription.language,
            raw_transcript=transcription.raw_text,
            transcript=clean_transcript,
            speaker_transcript=speaker_paragraphs,
            ocr_results=[
                {
                    "timestamp": f.timestamp,
                    "timestamp_seconds": f.timestamp_seconds,
                    "text": f.text,
                    "confidence": f.confidence,
                }
                for f in ocr.frames
            ],
            status="COMPLETED",
        )

    def _stage_chunk(
        self,
        meeting_id: int,
        paragraphs: List[CleanedParagraph],
        db: Session,
    ) -> List[ChunkRecord]:
        """
        Chunk the cleaned transcript and persist via MeetingChunkRepository.

        Non-critical — a failure logs a warning and returns [] so the pipeline
        can still finish with transcript + embeddings skipped.
        """
        with timed_stage("chunking"):
            # Check input quality
            if not paragraphs:
                logger.warning(
                    "[chunking] Received ZERO paragraphs for meeting %d. "
                    "Check that transcript processing succeeded. "
                    "Root cause: diarization may have failed or transcript was empty.",
                    meeting_id,
                )
                return []

            logger.debug(
                "[chunking] Starting with %d paragraphs (%d words total)",
                len(paragraphs),
                sum(len(p.paragraph.split()) for p in paragraphs),
            )

            try:
                chunks = self._chunker.chunk(paragraphs)
                if not chunks:
                    logger.warning(
                        "[chunking] SemanticChunker produced 0 chunks from %d paragraphs. "
                        "Paragraphs may be too short or fragmented. "
                        "Check CHUNK_SIZE_WORDS and MIN_CHUNK_WORDS settings.",
                        len(paragraphs),
                    )
                    return []

                # Pass the pipeline's open session so the inserts join the
                # same transaction.  The repository will NOT commit — the
                # pipeline controls that via _update_status.
                saved = self._chunk_repo.save_chunks(
                    meeting_id=meeting_id,
                    chunk_records=chunks,
                    db=db,
                )
                # Commit after bulk insert to make chunks visible
                db.commit()
                logger.info(
                    "[chunking] Saved %d chunks for meeting %d from %d paragraphs",
                    saved,
                    meeting_id,
                    len(paragraphs),
                )
                return chunks

            except Exception as exc:
                logger.warning(
                    "[chunking] Failed (%s) — skipping chunks for meeting %d",
                    exc,
                    meeting_id,
                )
                return []

    def _stage_embed(
        self,
        meeting_id: int,
        chunks: List[ChunkRecord],
        db: Session,
    ) -> None:
        """
        Generate vector embeddings for every chunk and store them via
        VectorStore.  Updates each chunk's embedding_status in the DB.

        Non-critical — failures are logged and the chunk's status is set
        to FAILED so the embedding worker can retry later.
        """
        if not chunks:
            logger.info("[embeddings] No chunks to embed for meeting %d", meeting_id)
            return

        with timed_stage("embeddings"):
            try:
                # Lazy import — EmbeddingService and VectorStore have heavy
                # deps (sentence-transformers, pgvector) that must not be
                # imported at module load time.
                from backend.services.ai.embeddings import EmbeddingService
                from backend.services.rag.vector_store import VectorStore

                embedder = EmbeddingService.from_settings()
                vector_store = VectorStore()

                # Fetch freshly-persisted ORM rows so we have their DB ids
                db_chunks = self._chunk_repo.get_meeting_chunks(meeting_id, db=db)
                if not db_chunks:
                    logger.warning(
                        "[embeddings] DB chunks not found for meeting %d", meeting_id
                    )
                    return

                texts = [c.text for c in db_chunks]

                # Generate all embeddings in one batched call
                vectors = embedder.generate_embeddings_batch(texts)

                succeeded: List[int] = []
                failed: List[int] = []

                for db_chunk, vector in zip(db_chunks, vectors):
                    try:
                        vector_store.upsert_embedding(
                            db=db,
                            chunk_id=db_chunk.id,
                            meeting_id=meeting_id,
                            embedding=vector,
                        )
                        succeeded.append(db_chunk.id)
                    except Exception as chunk_exc:
                        logger.warning(
                            "[embeddings] Failed for chunk_id=%d: %s",
                            db_chunk.id,
                            chunk_exc,
                        )
                        failed.append(db_chunk.id)

                # Batch-update statuses
                if succeeded:
                    from backend.crud.meeting_chunk import bulk_update_embedding_status

                    bulk_update_embedding_status(
                        db, succeeded, EmbeddingStatus.COMPLETED
                    )
                if failed:
                    from backend.crud.meeting_chunk import bulk_update_embedding_status

                    bulk_update_embedding_status(db, failed, EmbeddingStatus.FAILED)

                db.commit()
                logger.info(
                    "[embeddings] meeting %d — %d embedded, %d failed",
                    meeting_id,
                    len(succeeded),
                    len(failed),
                )

            except Exception as exc:
                logger.warning(
                    "[embeddings] Embedding stage failed for meeting %d: %s — "
                    "chunks remain PENDING for retry",
                    meeting_id,
                    exc,
                )
            finally:
                # Cleanup GPU memory regardless of success/failure
                try:
                    embedder.unload_model()
                    logger.debug("Embedding models unloaded and GPU cache cleared")
                except Exception:
                    pass  # torch may not have CUDA support

    # ------------------------------------------------------------------
    # DB helpers
    # ------------------------------------------------------------------

    def _update_status(
        self,
        meeting: Meeting,
        db: Session,
        status: Optional[MeetingStatus] = None,
        progress: Optional[int] = None,
        started: bool = False,
    ) -> None:
        if status is not None:
            meeting.status = status.value
            logger.info(
                "[pipeline] meeting_id=%d → %s (%d%%)",
                meeting.id,
                status.value,
                progress or meeting.progress,
            )
        if progress is not None:
            meeting.progress = progress
        if started:
            meeting.processing_started_at = datetime.now(timezone.utc)
        db.commit()

        # Publish status update to Redis pub/sub so WebSocket clients get real-time updates
        self._publish_progress_event(
            meeting_id=meeting.id,
            event=meeting.status,
            progress=meeting.progress,
        )

    def _mark_failed(self, meeting_id: int, db: Session, reason: str) -> None:
        try:
            meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
            if meeting:
                meeting.status = MeetingStatus.FAILED.value
                meeting.error_message = reason[:2000]
                meeting.processing_completed_at = datetime.now(timezone.utc)
                db.commit()
                # Publish failure event to Redis
                self._publish_progress_event(
                    meeting_id=meeting_id,
                    event=MeetingStatus.FAILED.value,
                    progress=meeting.progress,
                    error=reason[:500],
                )
        except Exception as db_exc:
            logger.error("Could not mark meeting %d as FAILED: %s", meeting_id, db_exc)

    def _publish_progress_event(
        self,
        meeting_id: int,
        event: str,
        progress: int,
        error: Optional[str] = None,
    ) -> None:
        """
        Publish a progress event to Redis pub/sub for real-time WebSocket updates.

        Failures to publish are logged but don't block the pipeline — the frontend
        can still poll GET /meetings/{id} for status updates.
        """
        try:
            import json
            import redis  # type: ignore

            redis_kwargs = settings.get_redis_connection_kwargs()
            client = redis.from_url(settings.REDIS_URL, **redis_kwargs)
            channel = f"meeting_progress:{meeting_id}"
            payload = json.dumps(
                {
                    "event": event,
                    "progress": progress,
                    "meeting_id": meeting_id,
                    "error": error,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
            )
            client.publish(channel, payload)
            logger.debug(
                "Published progress event to %s: %s (progress=%d%%)",
                channel,
                event,
                progress,
            )
        except Exception as exc:
            logger.debug(
                "Failed to publish progress to Redis (non-blocking): %s. "
                "Frontend can still poll GET /meetings/{id}.",
                exc,
            )


# ---------------------------------------------------------------------------
# Module-level entry point for BackgroundTasks
# ---------------------------------------------------------------------------


def run_pipeline_background(meeting_id: int) -> None:
    """
    Top-level function to pass to FastAPI BackgroundTasks.

    Usage in a route::

        background_tasks.add_task(run_pipeline_background, meeting.id)
    """
    logger.info("Background pipeline starting for meeting_id=%d", meeting_id)
    MeetingProcessingPipeline().process_meeting(meeting_id)
    logger.info("Background pipeline finished for meeting_id=%d", meeting_id)
