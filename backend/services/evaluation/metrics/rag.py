"""
evaluation/metrics/rag.py

RAG Evaluation Metrics for Phase 7.

Metrics:
- Retrieval Precision
- Retrieval Recall
- Context Relevance
- Answer Grounding
- Top-K Retrieval
- Vector Similarity
"""

from __future__ import annotations

import math
from typing import List, Optional, Dict, Any
from dataclasses import dataclass
from collections import Counter


@dataclass
class RAGMetrics:
    """RAG evaluation metrics."""
    retrieval_precision: float = 0.0
    retrieval_recall: float = 0.0
    context_relevance: float = 0.0
    answer_grounding: float = 0.0
    top_k_recall: float = 0.0
    vector_similarity: float = 0.0
    num_retrieved: int = 0
    num_relevant: int = 0
    
    @classmethod
    def calculate_retrieval_metrics(
        cls,
        retrieved_docs: List[str],
        relevant_docs: List[str],
        k: Optional[int] = None
    ) -> 'RAGMetrics':
        """
        Calculate retrieval metrics (Precision@K, Recall@K).
        
        Args:
            retrieved_docs: List of retrieved document IDs
            relevant_docs: List of relevant document IDs
            k: Number of results to consider (default: all)
        """
        if k:
            retrieved_docs = retrieved_docs[:k]
        
        retrieved_set = set(retrieved_docs)
        relevant_set = set(relevant_docs)
        
        true_positives = len(retrieved_set & relevant_set)
        
        # Precision@K
        precision = true_positives / len(retrieved_set) if retrieved_set else 0.0
        
        # Recall@K
        recall = true_positives / len(relevant_set) if relevant_set else 0.0
        
        return RAGMetrics(
            retrieval_precision=round(precision, 4),
            retrieval_recall=round(recall, 4),
            num_retrieved=len(retrieved_docs),
            num_relevant=len(relevant_docs),
        )
    
    @classmethod
    def calculate_context_relevance(
        cls,
        query: str,
        context: str,
        retrieved_chunks: List[str]
    ) -> float:
        """
        Calculate context relevance score.
        
        Uses keyword overlap between query and context as a proxy for relevance.
        """
        if not query or not context:
            return 0.0
        
        query_terms = set(query.lower().split())
        context_terms = set(context.lower().split())
        
        overlap = query_terms & context_terms
        relevance = len(overlap) / len(query_terms) if query_terms else 0.0
        
        return round(relevance, 4)
    
    @classmethod
    def calculate_answer_grounding(
        cls,
        answer: str,
        context: str
    ) -> float:
        """
        Calculate answer grounding score.
        
        Measures how well the answer is supported by the context.
        """
        if not answer or not context:
            return 0.0
        
        answer_terms = set(answer.lower().split())
        context_terms = set(context.lower().split())
        
        grounding_terms = answer_terms & context_terms
        grounding_ratio = len(grounding_terms) / len(answer_terms) if answer_terms else 0.0
        
        return round(grounding_ratio, 4)
    
    @classmethod
    def calculate_top_k_recall(
        cls,
        retrieved_docs: List[str],
        relevant_docs: List[str],
        k: int = 5
    ) -> float:
        """
        Calculate recall@K (recall considering only top K results).
        
        Args:
            retrieved_docs: Ordered list of retrieved document IDs
            relevant_docs: List of all relevant document IDs
            k: Number of top results to consider
        """
        top_k = retrieved_docs[:k]
        top_k_set = set(top_k)
        relevant_set = set(relevant_docs)
        
        hits = len(top_k_set & relevant_set)
        return round(hits / len(relevant_set) if relevant_set else 0.0, 4)
    
    @classmethod
    def calculate_vector_similarity(
        cls,
        query_embedding: List[float],
        doc_embeddings: List[List[float]]
    ) -> float:
        """
        Calculate average cosine similarity between query and documents.
        
        Args:
            query_embedding: Embedding vector for the query
            doc_embeddings: List of document embedding vectors
        """
        if not query_embedding or not doc_embeddings:
            return 0.0
        
        def cosine_sim(v1: List[float], v2: List[float]) -> float:
            dot_product = sum(a * b for a, b in zip(v1, v2))
            norm1 = math.sqrt(sum(a * a for a in v1))
            norm2 = math.sqrt(sum(b * b for b in v2))
            
            if norm1 == 0 or norm2 == 0:
                return 0.0
            
            return dot_product / (norm1 * norm2)
        
        similarities = [cosine_sim(query_embedding, doc) for doc in doc_embeddings]
        return round(sum(similarities) / len(similarities), 4)
    
    @classmethod
    def calculate_full_rag_metrics(
        cls,
        query: str,
        retrieved_chunks: List[str],
        context: str,
        answer: str,
        relevant_chunk_ids: List[str],
        retrieved_chunk_ids: List[str],
        query_embedding: Optional[List[float]] = None,
        doc_embeddings: Optional[List[List[float]]] = None
    ) -> 'RAGMetrics':
        """Calculate comprehensive RAG metrics."""
        metrics = cls.calculate_retrieval_metrics(
            retrieved_chunk_ids,
            relevant_chunk_ids
        )
        
        metrics.context_relevance = cls.calculate_context_relevance(
            query, context, retrieved_chunks
        )
        
        metrics.answer_grounding = cls.calculate_answer_grounding(
            answer, context
        )
        
        metrics.top_k_recall = cls.calculate_top_k_recall(
            retrieved_chunk_ids,
            relevant_chunk_ids,
            k=5
        )
        
        if query_embedding and doc_embeddings:
            metrics.vector_similarity = cls.calculate_vector_similarity(
                query_embedding, doc_embeddings
            )
        
        return metrics
    
    def to_dict(self) -> dict:
        """Convert metrics to dictionary."""
        return {
            "retrieval_precision": self.retrieval_precision,
            "retrieval_recall": self.retrieval_recall,
            "context_relevance": self.context_relevance,
            "answer_grounding": self.answer_grounding,
            "top_k_recall": self.top_k_recall,
            "vector_similarity": self.vector_similarity,
            "num_retrieved": self.num_retrieved,
            "num_relevant": self.num_relevant,
        }