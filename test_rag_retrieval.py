#!/usr/bin/env python3
"""Test RAG retrieval and context building"""

from backend.database.database import SessionLocal
from backend.services.rag.retriever import Retriever
from backend.services.rag.context_builder import ContextBuilder

db = SessionLocal()
try:
    retriever = Retriever(default_top_k=3, default_threshold=0.3)
    builder = ContextBuilder(max_tokens=3000)  # 3000 tokens budget
    
    questions = [
        "What were the key decisions made?",
        "What action items were assigned?",
        "Who is responsible for what?",
        "What risks were identified?"
    ]
    
    print("=" * 60)
    print("TESTING RAG RETRIEVAL")
    print("=" * 60)
    print()
    
    for question in questions:
        print(f"Question: {question}")
        
        # Retrieve chunks
        chunks = retriever.retrieve(db, question, meeting_id=62)
        print(f"  Retrieved {len(chunks)} chunks")
        
        if chunks:
            # Show top chunk
            top = chunks[0]
            print(f"  Top chunk (score={top.score:.3f}):")
            print(f"    Text: {top.text[:100]}...")
            print(f"    Speaker: {top.speaker}")
            print(f"    Time: {top.start_time:.1f}s - {top.end_time:.1f}s")
            
            # Build context
            context = builder.build(chunks)
            print(f"  Context length: {len(context)} chars, ~{len(context)//4} tokens")
        
        print()
    
    print("=" * 60)
    print("RAG RETRIEVAL TEST COMPLETE")
    print("=" * 60)
    
finally:
    db.close()
