/**
 * services/transcript.service.ts
 *
 * Service layer for the Transcript Viewer module.
 * All HTTP calls are centralised here — components never call axios directly.
 *
 * Endpoints consumed:
 *   GET /meetings/{id}/transcript  → full segment list
 *   GET /meetings/{id}             → meeting metadata (title, duration, language)
 */

import axios, { AxiosInstance, AxiosError } from "axios";
import type { TranscriptResponse, MeetingMeta } from "@/types/transcript";

// ---------------------------------------------------------------------------
// Axios instance — identical pattern to intelligence.service.ts
// ---------------------------------------------------------------------------

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const transcriptClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30_000,
  headers: { "Content-Type": "application/json" },
});

/** Attach JWT from localStorage before every request. */
transcriptClient.interceptors.request.use(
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
      if (status === 403) return "You don't have permission to view this transcript.";
      if (status === 404) return "Meeting or transcript not found.";
      if (status === 409) return data?.detail || "Meeting processing is not complete yet.";
      if (status >= 500) return "Server error. Please try again later.";
      return data?.detail || `Request failed with status ${status}`;
    }
    if (axiosError.request) return "Network error. Please check your connection.";
    return axiosError.message || "An unexpected error occurred.";
  }
  if (error instanceof Error) return error.message;
  return "An unknown error occurred.";
}

// ---------------------------------------------------------------------------
// Service methods
// ---------------------------------------------------------------------------

/**
 * Fetch all transcript segments for a meeting.
 *
 * GET /meetings/{id}/transcript
 *
 * @throws {Error} Normalised, user-friendly message on failure.
 */
export async function getTranscript(
  meetingId: number
): Promise<TranscriptResponse> {
  try {
    const response = await transcriptClient.get<TranscriptResponse>(
      `/meetings/${meetingId}/transcript`
    );
    return response.data;
  } catch (error) {
    throw new Error(normalizeError(error));
  }
}

/**
 * Fetch meeting metadata (title, duration, language, status).
 *
 * GET /meetings/{id}
 *
 * @throws {Error} Normalised, user-friendly message on failure.
 */
export async function getMeetingMeta(meetingId: number): Promise<MeetingMeta> {
  try {
    const response = await transcriptClient.get<MeetingMeta>(
      `/meetings/${meetingId}`
    );
    return response.data;
  } catch (error) {
    throw new Error(normalizeError(error));
  }
}

/** Expose the configured client for advanced / one-off requests. */
export { transcriptClient };
