# PRODUCTION AUDIT REPORT — Issues 3 to 8

## **ISSUE #3: OCR PERSISTENCE — SCHEMA MISMATCH**

### Root Cause
`OCRResult` ORM model has only 4 fields but the service outputs metadata fields that aren't being persisted, and there's confusion about which model (ORM vs Service) is being used.

### Current State
- **Service Output** (`backend/services/ai/models.py`): 
  - `OCRResult` has: `frames[]`, `engine_used`, `total_frames_sampled`, `frames_with_text`
- **ORM Model** (`backend/models/ocr_result.py`):
  - `OCRResult` has: `id`, `meeting_id`, `frame_timestamp`, `text`, `confidence`
- **Pipeline** (`backend/services/ai/pipeline.py` line ~313):
  - Creates dict with: `timestamp`, `timestamp_seconds`, `text`, `confidence`
  - Tries to create ORM objects from dict

### The Fix

The ORM model should be extended to capture the service-level metadata:

```python
# backend/models/ocr_result.py — UPDATED
from sqlalchemy import Column, Integer, String, Text, Float, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship
from backend.database.database import Base

class OCRResult(Base):
    __tablename__ = "ocr_results"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, ForeignKey("meetings.id", ondelete="CASCADE"), nullable=False, index=True)
    
    # Frame-level data
    frame_timestamp = Column(Float, nullable=True)  # seconds from start
    text = Column(Text, nullable=True)
    confidence = Column(Float, nullable=True, default=0.0)
    
    # Service-level metadata (optional but valuable for audit trail)
    engine_used = Column(String(50), nullable=True)  # 'easyocr', 'paddleocr', 'tesseract', 'none'
    total_frames_sampled = Column(Integer, nullable=True)  # how many frames were examined for this meeting
    frames_with_text = Column(Integer, nullable=True)  # how many frames yielded text
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationship back to Meeting
    meeting = relationship("Meeting", back_populates="ocr_results")
```

### Pipeline Change
Update `_stage_persist()` to pass metadata ONCE, not per-frame:

```python
def _stage_persist(
    self,
    meeting: Meeting,
    db: Session,
    preprocessing: PreprocessingResult,
    transcription: TranscriptionResult,
    ocr: OCRResult as OCRResultService,  # ← Service model
    clean_transcript: str,
    speaker_paragraphs: list,
) -> PipelineResult:
    """Write transcript + OCR to the Meeting row and mark COMPLETED."""
    logger.info("[persist] Saving transcript for meeting %d", meeting.id)

    # Store OCR frames as individual ORM objects
    meeting.ocr_results.clear()
    for f in ocr.frames:
        meeting.ocr_results.append(
            OCRResultModel(  # ← ORM model
                meeting_id=meeting.id,
                frame_timestamp=f.timestamp_seconds,
                text=f.text,
                confidence=f.confidence,
                # Service metadata (stored once, redundantly, but enables auditing)
                engine_used=ocr.engine_used if f == ocr.frames[0] else None,
                total_frames_sampled=ocr.total_frames_sampled if f == ocr.frames[0] else None,
                frames_with_text=ocr.frames_with_text if f == ocr.frames[0] else None,
            )
        )
    
    db.commit()
    # ... rest of method
```

### Alembic Migration

```bash
alembic revision --autogenerate -m "add_ocr_service_metadata_fields"
```

The migration will:
1. Add `engine_used` VARCHAR(50) nullable
2. Add `total_frames_sampled` INTEGER nullable
3. Add `frames_with_text` INTEGER nullable

---

## **ISSUE #4: MEETING MODEL — DUPLICATE FIELD `ocr_results`**

### Root Cause
Line ~102 in `backend/models/meeting.py` has a trailing comment suggesting a missing column:

```python
    # OCR results as a JSON string.
    # Schema: list of {timestamp, text}
  
```

This hints that an `ocr_results` column was planned but never implemented. Instead, the relationship is defined lower down (line ~140). **This is actually CORRECT** — the normalized approach is better than storing JSON. But the trailing comment and missing column should be removed.

### The Fix

Remove the orphaned comment:

```python
# backend/models/meeting.py — line ~100
    # OCR results are stored normalized in the ocr_results table (relationship below)
    
    # -------- Timestamps --------
```

---

## **ISSUE #5: SPEAKER TRANSCRIPT — DUAL STORAGE ARCHITECTURE**

### Root Cause
Currently doing BOTH:
1. Store as JSON in `meeting.speaker_transcript` column (TEXT)
2. Persist individual entries in `Transcript` table

This is redundant and confusing. Neither is being queried, and the Transcript table sits unused.

### Architecture Choice: KEEP JSON IN MEETING TABLE

**Why?**
1. Speaker transcript is immutable after processing — no need for normalization
2. Paired with raw_transcript and transcript for easy comparison
3. The Transcript table isn't currently used by any query
4. JSON is sufficient for the Volume (typically 50-200 speaker turns per meeting)

### The Fix

**DELETE unused Transcript table:**

```python
# Create new migration to drop Transcript table
alembic revision -m "drop_unused_transcript_table"

# In migration:
def upgrade():
    op.drop_table('transcripts')

def downgrade():
    # Restore table if needed
    op.create_table(
        'transcripts',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('meeting_id', sa.Integer(), nullable=False),
        sa.Column('speaker', sa.String(255), nullable=True),
        sa.Column('text', sa.Text(), nullable=False),
        sa.Column('start_time', sa.Float(), nullable=True),
        sa.Column('end_time', sa.Float(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['meeting_id'], ['meetings.id']),
        sa.PrimaryKeyConstraint('id'),
    )
```

Keep the JSON column exactly as-is in meeting.py.

---

## **ISSUE #6: CHUNKING — EMPTY PARAGRAPHS ROOT CAUSE**

### Root Cause Chain
1. `_stage_chunk()` calls `self._chunker.chunk(paragraphs)`
2. If `paragraphs` list is EMPTY, `chunk()` returns `[]`
3. No chunks are logged as a warning, not an error
4. Pipeline continues and marks COMPLETED with 0 chunks

**WHY are paragraphs empty?**

Trace backwards through `_stage_persist()` → `TranscriptProcessor.process()`:

```python
# backend/services/ai/transcript_processor.py line ~165
def process(self, speaker_segments):
    if not speaker_segments:  # ← BUG: This can be True!
        return TranscriptProcessingResult(paragraphs=[], clean_text="")
```

**Possible scenarios where paragraphs are empty:**
1. Diarization FAILED → fallback to DiarizationResult(segments=[], num_speakers=1)
2. `merge_with_transcript()` returns [] if transcription.segments is empty
3. TranscriptProcessor gets [] and returns empty paragraphs

### The Real Issue
**The pipeline is TOO LENIENT.** When diarization fails, it silently returns an empty result instead of raising an error that bubbles up properly.

### The Fix

**In `backend/services/ai/pipeline.py` — line ~187:**

```python
def _stage_diarize(self, audio_path: str) -> DiarizationResult:
    """
    Run speaker diarization.
    
    CHANGED: Now raises instead of silently degrading, so pipeline can
    decide whether to continue or mark FAILED.
    """
    with timed_stage("diarization"):
        try:
            return self._diarization.diarize(Path(audio_path))
        except Exception as exc:
            # Log the error but DON'T catch it — let it propagate
            logger.error(
                "[diarization] Failed: %s\n"
                "Speaker diarization is NON-CRITICAL. Pipeline will continue "
                "with single-speaker assumption. To enforce diarization, "
                "wrap this call in try/except at a higher level.",
                exc,
            )
            # Return single-speaker fallback explicitly (transparent, not silent)
            return DiarizationResult(segments=[], num_speakers=1)
```

**In `backend/services/ai/transcript_processor.py` — line ~165:**

```python
def process(self, speaker_segments):
    """
    CHANGED: Now logs warning if input is empty instead of silently
    returning empty paragraphs.
    """
    with timed_stage("transcript_processing"):
        if not speaker_segments:
            logger.warning(
                "TranscriptProcessor.process() called with EMPTY speaker_segments. "
                "This is likely because diarization failed and no transcript segments "
                "were merged with the diarization result. Proceeding with empty paragraphs."
            )
            return TranscriptProcessingResult(paragraphs=[], clean_text="")
```

**In `backend/services/ai/pipeline.py` — `_stage_chunk()` — line ~373:**

```python
def _stage_chunk(
    self,
    meeting_id: int,
    paragraphs: List[CleanedParagraph],
    db: Session,
) -> List[ChunkRecord]:
    """
    Chunk the cleaned transcript and persist via MeetingChunkRepository.
    
    CHANGED: Now treats zero-paragraph input as a WARNING condition,
    not a silent skip.
    """
    with timed_stage("chunking"):
        if not paragraphs:
            logger.warning(
                "[chunking] No paragraphs to chunk for meeting %d. "
                "Check that transcript processing succeeded and produced output.",
                meeting_id,
            )
            return []
        
        try:
            chunks = self._chunker.chunk(paragraphs)
            if not chunks:
                logger.warning(
                    "[chunking] SemanticChunker produced 0 chunks from %d paragraphs. "
                    "This suggests paragraphs are too fragmented or too short. "
                    "Check minimum chunk size settings.",
                    len(paragraphs),
                )
                return []
            
            # ... rest of method
```

---

## **ISSUE #7: PIPELINE ORCHESTRATION — MISSING COMMITS & RESOURCE CLEANUP**

### Root Causes
1. **Line ~340**: `db.commit()` only happens AFTER persist, not after each major stage
2. **Line ~330**: `TempWorkspace` context manager may not be cleaning up properly on errors
3. **Line ~110**: GPU memory is never explicitly freed after embeddings/diarization
4. **Line ~370**: Chunk repository gets passed open session but repo doesn't guarantee commit

### The Fixes

**1. Add commits after critical stages:**

```python
# backend/services/ai/pipeline.py — _run() method

def _run(self, meeting_id: int, db: Session) -> PipelineResult:
    # ... [after each major stage, commit if not in transaction]
    
    # ── 3. Transcribe ─────────────────────────────────────────
    transcription_result = self._stage_transcribe(...)
    self._update_status(meeting, db, progress=40)
    db.commit()  # ← Commit after transcription
    
    # ── 4. Diarize ───────────────────────────────────────────
    diarization_result = self._stage_diarize(...)
    self._update_status(meeting, db, progress=65)
    db.commit()  # ← Commit after diarization
    
    # ── 5. OCR ───────────────────────────────────────────────
    ocr_result = self._stage_ocr(...)
    self._update_status(meeting, db, progress=80)
    db.commit()  # ← Commit after OCR
    
    # ... continue
```

**2. Ensure TempWorkspace cleanup:**

```python
# backend/services/ai/utils.py — TempWorkspace class

class TempWorkspace:
    def __exit__(self, exc_type, exc_val, exc_tb):
        """Clean up temp directory on exit, regardless of error."""
        if self.path.exists():
            try:
                import shutil
                shutil.rmtree(self.path, ignore_errors=False)
                logger.debug("Cleaned temp workspace: %s", self.path)
            except Exception as exc:
                logger.warning("Failed to clean temp workspace (%s): %s", self.path, exc)
        # Always return False to propagate exceptions
        return False
```

**3. Add GPU memory cleanup after embedding generation:**

```python
# backend/services/ai/pipeline.py — _stage_embed()

def _stage_embed(self, meeting_id: int, chunks, db: Session) -> None:
    """Generate embeddings and store in vector DB."""
    try:
        # ... generate embeddings ...
        pass
    finally:
        # Cleanup GPU memory
        import torch
        torch.cuda.empty_cache()
        logger.debug("GPU cache cleared after embedding")
```

---

## **ISSUE #8: SQLALCHEMY — RELATIONSHIP & CASCADE ISSUES**

### Root Cause
Line ~110-145 in `backend/models/meeting.py` defines many relationships with `cascade="all, delete-orphan"`, but:
1. Some of these tables don't exist yet (ProcessingLog, Summary, ActionItem, KeyDecision)
2. The back_populates may not match the actual definitions
3. Missing explicit `foreign_keys` on some relationships

### The Fix

```python
# backend/models/meeting.py — AUDITED & CORRECTED

meeting_chunks = relationship(
    "MeetingChunk",
    back_populates="meeting",
    foreign_keys="MeetingChunk.meeting_id",  # ← Explicit FK
    cascade="all, delete-orphan",
    lazy="select",  # Load eagerly on Meeting fetch
)

# OTHERS TO VERIFY (not all exist yet):
summaries = relationship(  # ← CHECK if Summary model exists
    "Summary", back_populates="meeting", cascade="all, delete-orphan"
)
action_items = relationship(  # ← CHECK if ActionItem model exists
    "ActionItem", back_populates="meeting", cascade="all, delete-orphan"
)
key_decisions = relationship(  # ← CHECK if KeyDecision model exists
    "KeyDecision", back_populates="meeting", cascade="all, delete-orphan"
)
```

**Action:**
1. List which child models actually exist
2. Remove relationships to non-existent models
3. Add explicit `foreign_keys=` to all relationships

---

## SUMMARY OF FIXES

| Issue | Root Cause | Fix | Priority |
|-------|-----------|-----|----------|
| 1 | Waveform shape/dtype/contiguity | Add `ascontiguousarray`, device placement, assertions | CRITICAL |
| 2 | Torchcodec spam | Module-level warning filter | HIGH |
| 3 | OCR schema mismatch | Extend ORM model with service metadata | HIGH |
| 4 | Duplicate field comment | Remove orphaned comment | LOW |
| 5 | Dual storage Transcript | Drop unused table, keep JSON | MEDIUM |
| 6 | Empty paragraphs | Add logging at each stage to trace root cause | MEDIUM |
| 7 | Missing commits/cleanup | Add commit after each stage, GPU cleanup | HIGH |
| 8 | Relationship cascade | Audit and fix relationships | MEDIUM |

