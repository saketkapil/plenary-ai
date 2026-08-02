# Semantic Chunks Quick Start

## What Was Fixed
✅ Semantic embeddings now accessible via API  
✅ New endpoint: `GET /meetings/{id}/chunks`  
✅ Returns 384-dimensional vectors + full chunk metadata

## New Endpoint

```
GET /meetings/{meeting_id}/chunks
```

**Headers:** `Authorization: Bearer <JWT_TOKEN>`

**Response:** List of MeetingChunkResponse objects with:
- `id`, `meeting_id`, `chunk_index`
- `text` — the chunk content
- `speaker` — who spoke it
- `start_time`, `end_time` — timing in seconds
- `embedding_status` — "completed", "pending", "failed", etc.
- `embedding` — 384-float vector (null if not available)
- `created_at` — timestamp

## Files Changed
1. `backend/models/meeting_chunk.py`
   - Added: `embedding` column
   - Added: `updated_at` column

2. `backend/schemas/meeting_chunk.py`
   - Extended `MeetingChunkResponse` to include all metadata + embedding

3. `backend/routes/meeting.py`
   - Added: new `get_meeting_chunks` route handler
   - Added: import for `MeetingChunkResponse`

## How to Test

```bash
# Start server
python -m uvicorn backend.main:app --reload

# In another terminal, get your JWT token (example with curl)
JWT_TOKEN="your_token_here"

# Fetch chunks
curl -H "Authorization: Bearer $JWT_TOKEN" \
  http://localhost:8000/meetings/28/chunks

# Or use Swagger UI
# Visit http://localhost:8000/docs → Find "GET /meetings/{meeting_id}/chunks"
```

## Frontend Usage

```javascript
// Fetch chunks with embeddings
async function getChunksWithEmbeddings(meetingId, token) {
  const res = await fetch(`/meetings/${meetingId}/chunks`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json(); // List of chunks with embeddings
}

// Example: Display chunk with embedding info
const chunks = await getChunksWithEmbeddings(28, token);
chunks.forEach(chunk => {
  console.log(`[${chunk.speaker}] ${chunk.text}`);
  console.log(`  Embedding: ${chunk.embedding ? '✓ Present' : '✗ Missing'}`);
  if (chunk.embedding) {
    console.log(`  Dims: ${chunk.embedding.length}`);
    console.log(`  First 5 values: ${chunk.embedding.slice(0, 5)}`);
  }
});
```

## Dependencies Installed
- `celery` — for background task processing
- `redis` — for caching and task queuing

Run: `pip install celery redis` (or `pip install -r requirements.txt`)

## Next Steps
- Frontend can now fetch chunks with embeddings
- Use embeddings for semantic search, clustering, similarity matching
- See SEMANTIC_CHUNKS_FIX.md for detailed technical documentation
