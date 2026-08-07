/**
 * services/search.service.ts
 *
 * Service layer for Module 9 — Global AI Search.
 *
 * Endpoints consumed:
 *   GET /search?q=&skip=&limit=   → meeting-level search (title/description/transcript)
 *
 * Per-meeting content (action items, decisions, questions) is fetched via
 * existing services and searched client-side in the hook.
 */

import axios, { AxiosError } from "axios";
import { intelligenceClient } from "@/services/intelligence.service";
import type { SearchResponse } from "@/types/search";

// ---------------------------------------------------------------------------
// Error normalisation
// ---------------------------------------------------------------------------

function normalizeError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const e = error as AxiosError<{ detail?: string }>;
    if (e.response) {
      const { status, data } = e.response;
      if (status === 401) return "Unauthorized. Please log in again.";
      if (status === 403) return "You don't have permission to search.";
      if (status === 422) return "Invalid search query.";
      if (status >= 500) return "Server error. Please try again.";
      return data?.detail ?? `Request failed with status ${status}`;
    }
    if (e.request) return "Network error. Please check your connection.";
    return e.message ?? "An unexpected error occurred.";
  }
  if (error instanceof Error) return error.message;
  return "An unknown error occurred.";
}

// ---------------------------------------------------------------------------
// Service methods
// ---------------------------------------------------------------------------

/**
 * Full-text search across all user's meetings.
 * GET /search?q=&skip=&limit=
 *
 * Returns meetings whose title, description, or transcript contains the query.
 */
export async function searchMeetings(
  query: string,
  skip = 0,
  limit = 50
): Promise<SearchResponse> {
  try {
    const response = await intelligenceClient.get<SearchResponse>("/search", {
      params: { q: query, skip, limit },
    });
    return response.data;
  } catch (error) {
    throw new Error(normalizeError(error));
  }
}

// Re-export existing per-meeting content fetchers
export { getMeetingMetadata } from "@/services/intelligence.service";
