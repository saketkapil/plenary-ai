#!/usr/bin/env python3
"""Test RAG retrieval with proper 384-dim query embedding"""

from backend.database.database import SessionLocal
from backend.services.rag.retriever import Retriever
from backend.services.rag.context_builder import ContextBuilder
from backend.services.ai.embeddings import EmbeddingService

# Get a real embedding for a test query
embedder = EmbeddingService.from_settings()
test_query = "What were the key decisions made?"
query_embedding = embedder.generate_embedding(test_query)

print(f"Query: {test_query}")
print(f"Query embedding dimensions: {len(query_embedding)}")

db = SessionLocal()
try:
    retriever = Retriever(default_top_k=3, default_threshold=0.1)
    builder = ContextBuilder(max_tokens=3000)
    
    # Retrieve chunks
    chunks = retriever.retrieve(db, test_query, meeting_id=62)
    print(f"\nRetrieved {len(chunks)} chunks")
    
    if chunks:
        for i, chunk in enumerate(chunks[:3]):
            print(f"\nTop chunk {i+1}:")
            print(f"  Score: {chunk.score:.4f}")
            print(f"  Text: {chunk.text[:100]}...")
            print(f"  Speaker: {chunk.speaker}")
        
        # Build context
        context = builder.build(chunks)
        print(f"\nContext length: {len(context)} chars")
    else:
        print("No chunks retrieved! Checking embeddings...")
        
        # Check actual embedding data
        from sqlalchemy import text
        result = db.execute(text(
            'SELECT id, chunk_index, embedding '
            'FROM meeting_chunks WHERE meeting_id = 62 LIMIT 1'
        ))
        for row in result:
            print(f"Chunk {row.chunk_index} embedding type: {type(row.embedding)}")
            if isinstance(row.embedding, str):
                print(f"  First 100 chars: {row.embedding[:100]}")
            elif isinstance(row.embedding, list):
                print(f"  Length: {len(row.embedding)}")
                
finally:
    db.close()
