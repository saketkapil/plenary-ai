/**
 * services/action-items.service.ts
 *
 * Service layer for the Action Center module.
 * All HTTP calls centralised here — components never call axios directly.
 *
 * Endpoint consumed:
 *   GET /meetings/{id}/action-items  → ActionItemsListResponse
 */

import axios, { AxiosInstance, AxiosError } from "axios";
import type { ActionItemsListResponse } from "@/types/action-item";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// ---------------------------------------------------------------------------
// Axios instance — same pattern as intelligence.service.ts
// ---------------------------------------------------------------------------

const actionItemsClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30_000,
  headers: { "Content-Type": "application/json" },
});

/** Attach JWT from localStorage before every request. */
actionItemsClient.interceptors.request.use(
  (config) => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("access_token");
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ---------------------------------------------------------------------------
// Error normalisation
// ---------------------------------------------------------------------------

function normalizeError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<{ detail?: string }>;
    if (axiosError.response) {
      const { status, data } = axiosError.response;
      if (status === 401) return "Unauthorized. Please log in again.";
      if (status === 403)
        return "You don't have permission to access this meeting.";
      if (status === 404) return "Meeting not found.";
      if (status === 409)
        return data?.detail || "Meeting processing is not complete yet.";
      if (status >= 500) return "Server error. Please try again later.";
      return data?.detail || `Request failed with status ${status}`;
    }
    if (axiosError.request)
      return "Network error. Please check your connection.";
    return axiosError.message || "An unexpected error occurred.";
  }
  if (error instanceof Error) return error.message;
  return "An unknown error occurred.";
}

// ---------------------------------------------------------------------------
// Service methods
// ---------------------------------------------------------------------------

/**
 * Fetch all action items for a meeting.
 *
 * GET /meetings/{id}/action-items
 *
 * Returns:
 *   - meeting_id
 *   - action_items[]  — id, meeting_id, task, assignee, deadline, status, created_at
 *   - total
 *
 * @throws {Error} Normalised, user-friendly message on failure.
 */
export async function getActionItems(
  meetingId: number
): Promise<ActionItemsListResponse> {
  try {
    const response = await actionItemsClient.get<ActionItemsListResponse>(
      `/meetings/${meetingId}/action-items`
    );
    return response.data;
  } catch (error) {
    throw new Error(normalizeError(error));
  }
}

/** Expose the configured client for advanced / one-off requests. */
export { actionItemsClient };
