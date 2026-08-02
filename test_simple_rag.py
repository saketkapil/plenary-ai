#!/usr/bin/env python3
"""Simple RAG test with known meeting chunks"""

from backend.database.database import SessionLocal
from backend.services.rag.retriever import Retriever
from backend.services.rag.context_builder import ContextBuilder
from sqlalchemy import select, text

db = SessionLocal()
try:
    retriever = Retriever(default_top_k=3, default_threshold=0.1)
    
    # Get actual chunk text from DB
    result = db.execute(text(
        'SELECT id, chunk_index, text FROM meeting_chunks WHERE meeting_id = 62 ORDER BY chunk_index LIMIT 3'
    ))
    chunks = result.fetchall()
    
    print("=" * 60)
    print("TESTING RAG WITH ACTUAL CHUNK TEXT")
    print("=" * 60)
    print()
    
    for chunk in chunks:
        chunk_text = chunk.text[:80]
        print(f"Chunk {chunk.chunk_index}: {chunk_text}...")
        
        # Use chunk text as a "question" (simulating similar text retrieval)
        retrieved = retriever.retrieve(db, chunk_text, meeting_id=62)
        print(f"  Retrieved {len(retrieved)} chunks (should find itself)")
        
        if retrieved:
            top = retrieved[0]
            print(f"  Score: {top.score:.4f}")
            print(f"  Matched chunk {top.chunk_index}")
        
        print()
    
    print("=" * 60)
    
finally:
    db.close()
