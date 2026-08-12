/**
 * services/intelligence.service.ts
 *
 * Service layer for Meeting Intelligence API calls.
 * All HTTP requests are centralized here. Components never call axios directly.
 *
 * Responsibilities:
 *   - Configure axios instance with auth headers
 *   - Define typed service methods for each endpoint
 *   - Normalize errors into user-friendly messages
 *   - Export reusable instance for all intelligence queries
 */

import axios, { AxiosInstance, AxiosError } from "axios";
import type {
    MeetingIntelligenceResult,
    MeetingPipelineResult,
} from "@/types/intelligence";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const REQUEST_TIMEOUT_MS = 30000;

// ---------------------------------------------------------------------------
// Axios instance
// ---------------------------------------------------------------------------

/**
 * Reusable axios instance with:
 *   - Base URL
 *   - Timeout
 *   - Authorization header (from localStorage)
 *   - Content-Type: application/json
 */
const intelligenceClient: AxiosInstance = axios.create({
    baseURL: API_BASE_URL,
    timeout: REQUEST_TIMEOUT_MS,
    headers: {
        "Content-Type": "application/json",
    },
});

/**
 * Request interceptor — attach JWT token from localStorage.
 * This runs before every request.
 */
intelligenceClient.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem("access_token");
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// ---------------------------------------------------------------------------
// Error normalization
// ---------------------------------------------------------------------------

/**
 * Normalize axios errors into user-friendly messages.
 * Returns a plain string error message suitable for UI display.
 */
function normalizeError(error: unknown): string {
    if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError<{ detail?: string }>;

        // Backend returned an error response
        if (axiosError.response) {
            const status = axiosError.response.status;
            const detail = axiosError.response.data?.detail;

            if (status === 401) {
                return "Unauthorized. Please log in again.";
            }
            if (status === 403) {
                return "You don't have permission to access this meeting.";
            }
            if (status === 404) {
                return "Meeting not found.";
            }
            if (status === 409) {
                return detail || "Meeting processing is not complete yet.";
            }
            if (status === 422) {
                return detail || "Invalid request. Please try again.";
            }
            if (status >= 500) {
                return "Server error. Please try again later.";
            }

            return detail || `Request failed with status ${status}`;
        }

        // Network error (no response from server)
        if (axiosError.request) {
            return "Network error. Please check your connection.";
        }

        // Request setup error
        return axiosError.message || "An unexpected error occurred.";
    }

    // Non-axios error
    if (error instanceof Error) {
        return error.message;
    }

    return "An unknown error occurred.";
}

// ---------------------------------------------------------------------------
// Service methods
// ---------------------------------------------------------------------------

/**
 * Fetch AI intelligence for a meeting.
 *
 * POST /meetings/{id}/intelligence
 *
 * Returns:
 *   - Executive brief
 *   - Summary
 *   - Action items
 *   - Decisions
 *   - Risks
 *   - Timeline
 *   - Speaker insights
 *   - Recommendations
 *
 * @throws {Error} Normalized error message
 */
export async function getMeetingIntelligence(
    meetingId: number
): Promise<MeetingIntelligenceResult> {
    try {
        const response = await intelligenceClient.post(
            `/meetings/${meetingId}/intelligence`,
            {
                // Request all post-processing features
                include_timeline: true,
                include_speaker_insights: true,
                include_insights: true,
                include_recommendations: true,
            }
        );
        return response.data as MeetingIntelligenceResult;
    } catch (error) {
        throw new Error(normalizeError(error));
    }
}

/**
 * Fetch pipeline result for a meeting (transcript, OCR, metadata).
 *
 * GET /meetings/{id}/result
 *
 * Returns:
 *   - Language
 *   - Duration
 *   - Raw transcript
 *   - Cleaned transcript
 *   - Speaker transcript
 *   - OCR results
 *
 * @throws {Error} Normalized error message
 */
export async function getMeetingResult(
    meetingId: number
): Promise<MeetingPipelineResult> {
    try {
        const response = await intelligenceClient.get<MeetingPipelineResult>(
            `/meetings/${meetingId}/result`
        );
        return response.data;
    } catch (error) {
        throw new Error(normalizeError(error));
    }
}

/**
 * Fetch basic meeting metadata (for header display).
 *
 * GET /meetings/{id}
 *
 * Returns meeting title, status, progress, dates, etc.
 * This is a lighter alternative to getMeetingResult when you only need metadata.
 *
 * @throws {Error} Normalized error message
 */
export async function getMeetingMetadata(meetingId: number): Promise<{
    id: number;
    title: string;
    description: string | null;
    status: string;
    progress: number;
    language: string | null;
    duration: number | null;
    uploaded_by: number;
    created_at: string;
    updated_at: string;
    processing_started_at: string | null;
    processing_completed_at: string | null;
}> {
    try {
        const response = await intelligenceClient.get(`/meetings/${meetingId}`);
        return response.data;
    } catch (error) {
        throw new Error(normalizeError(error));
    }
}

// ---------------------------------------------------------------------------
// Export axios instance for advanced use cases
// ---------------------------------------------------------------------------

/**
 * Export the configured axios instance for direct use if needed.
 * Prefer using the typed service methods above.
 */
export { intelligenceClient };
