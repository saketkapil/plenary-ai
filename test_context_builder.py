#!/usr/bin/env python3
"""Test Context Builder with retrieved chunks"""

from backend.database.database import SessionLocal
from backend.services.rag.retriever import Retriever
from backend.services.rag.context_builder import ContextBuilder

db = SessionLocal()
try:
    retriever = Retriever(default_top_k=5, default_threshold=0.1)
    
    questions = [
        "What were the key decisions made?",
        "What action items were assigned?",
        "What risks were identified?",
    ]
    
    print("=" * 60)
    print("TESTING CONTEXT BUILDER")
    print("=" * 60)
    print()
    
    for question in questions:
        print(f"Question: {question}")
        
        # Retrieve chunks
        chunks = retriever.retrieve(db, question, meeting_id=62)
        print(f"  Retrieved {len(chunks)} chunks")
        
        if chunks:
            # Build context with different budgets
            for budget in [1000, 2000, 4000]:
                builder = ContextBuilder(max_tokens=budget)
                context = builder.build(chunks)
                token_est = len(context) // 4
                print(f"  Context (budget={budget}t): {len(context)} chars, ~{token_est}t, dropped={builder.build_with_metadata(chunks).dropped_count}")
        else:
            print("  No chunks found")
        
        print()
    
    print("=" * 60)
    print("CONTEXT BUILDER TEST COMPLETE")
    print("=" * 60)
    
finally:
    db.close()
