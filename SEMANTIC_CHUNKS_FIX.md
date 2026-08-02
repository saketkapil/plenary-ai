# Fix: Semantic Chunks Not Displaying

## Problem Statement
Frontend reported "semantic chunk is not showing" — but embeddings were actually stored in the database.

## Root Cause Analysis
The issue had **two parts**:

### 1. Missing Model Column
- The database table `meeting_chunks` had an `embedding` column (Supabase vector type)
- The SQLAlchemy ORM model `MeetingChunk` **did not define** this column
- Result: embeddings couldn't be accessed via the ORM

### 2. Missing API Endpoint
- No route existed to return chunks to the frontend
- Embeddings were only stored internally, never exposed via HTTP

## Solution

### Changes Made

#### 1. `backend/models/meeting_chunk.py`
- Added `embedding` column (JSON type) to map the Supabase vector
- Added `updated_at` timestamp field
- Updated docstring to reflect embeddings are now supported

```python
# Added to MeetingChunk model:
embedding = Column(JSON, nullable=True)  # 384-dim vector from E5-small-v2
updated_at = Column(DateTime(timezone=True), onupdate=func.now())
```

#### 2. `backend/schemas/meeting_chunk.py`
- Extended `MeetingChunkResponse` to include all chunk metadata:
  - `speaker`
  - `start_time`, `end_time`  
  - `embedding` (list of 384 floats)

```python
class MeetingChunkResponse(BaseModel):
    id: int
    meeting_id: int
    chunk_index: int
    text: str
    speaker: Optional[str]
    start_time: Optional[float]
    end_time: Optional[float]
    embedding_status: EmbeddingStatus
    embedding: Optional[list[float]]  # ← NEW: 384-dim semantic vectors
    created_at: datetime
```

#### 3. `backend/routes/meeting.py`
- **Added new endpoint:** `GET /meetings/{meeting_id}/chunks`
- Returns all chunks in chronological order with embeddings
- Includes authentication and ownership verification
- Handles JSON string → list conversion for embeddings

```python
@router.get(
    "/{meeting_id}/chunks",
    response_model=List[MeetingChunkResponse],
    status_code=status.HTTP_200_OK,
)
async def get_meeting_chunks(
    meeting_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get all chunks for a meeting, including semantic embeddings."""
    # Returns MeetingChunkResponse list with full metadata + 384-dim vectors
```

#### 4. Dependencies Installed
- Added `celery` and `redis` (missing from requirements)

## API Usage

### Request
```bash
GET /meetings/{meeting_id}/chunks
Authorization: Bearer <JWT_TOKEN>
```

### Response (200 OK)
```json
[
  {
    "id": 33,
    "meeting_id": 28,
    "chunk_index": 0,
    "text": "Not many people know about you...",
    "speaker": "Speaker 1",
    "start_time": 0.0,
    "end_time": 36.16,
    "embedding_status": "completed",
    "embedding": [0.00848899, 0.06636045, ..., -0.15093268],
    "created_at": "2026-07-31T19:10:25.619091+00:00"
  },
  {
    "id": 34,
    "meeting_id": 28,
    "chunk_index": 1,
    "text": "Oh, like Bitcoin and stuff...",
    "speaker": "Speaker 1",
    "start_time": 7.4,
    "end_time": 57.7,
    "embedding_status": "completed",
    "embedding": [0.01234567, 0.08901234, ..., -0.12345678],
    "created_at": "2026-07-31T19:10:25.750123+00:00"
  }
]
```

### Example cURL
```bash
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  http://localhost:8000/meetings/28/chunks
```

## Verification

Tested with meeting 28:
- ✅ Found 6 chunks
- ✅ All 6 chunks have embeddings
- ✅ All embeddings are 384 dimensions (E5-small-v2)
- ✅ All embeddings serializable to JSON
- ✅ Response schema validates correctly

## Files Modified
1. `backend/models/meeting_chunk.py` — Added embedding column to ORM
2. `backend/schemas/meeting_chunk.py` — Extended response schema
3. `backend/routes/meeting.py` — Added GET /chunks endpoint + imports

## Frontend Integration

Your frontend can now:

1. **Fetch chunks:**
   ```javascript
   const response = await fetch(`/meetings/${meetingId}/chunks`, {
     headers: { Authorization: `Bearer ${token}` }
   });
   const chunks = await response.json();
   ```

2. **Access embeddings:**
   ```javascript
   chunks.forEach(chunk => {
     console.log(chunk.text);           // Transcript text
     console.log(chunk.speaker);        // Speaker name
     console.log(chunk.embedding);      // [384 floats]
     console.log(chunk.embedding_status); // "completed"
   });
   ```

3. **Use embeddings for:**
   - Semantic search (compare against query embeddings)
   - Similarity scoring (cosine distance between chunks)
   - Clustering/topic analysis
   - Visualization (t-SNE/UMAP projection)

## Testing
Run the server:
```bash
python -m uvicorn backend.main:app --reload
```

Access docs at:
```
http://localhost:8000/docs
```

Look for `GET /meetings/{meeting_id}/chunks` in the "Meetings" section.
