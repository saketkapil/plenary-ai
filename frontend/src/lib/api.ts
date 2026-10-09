import axios from "axios";
import { getCookie, deleteCookie } from "@/lib/cookies";

export const getApiBaseUrl = (): string => {
  const envUrl = process.env.NEXT_PUBLIC_API_URL;
  if (
    envUrl &&
    !envUrl.includes("your-render-backend-url") &&
    !envUrl.includes("api.example.com")
  ) {
    return envUrl.replace(/\/$/, "");
  }

  // When deployed in browser on production (e.g. plenary-ai.vercel.app), default to production Render backend
  if (typeof window !== "undefined") {
    const hostname = window.location.hostname;
    if (hostname !== "localhost" && hostname !== "127.0.0.1") {
      return "https://plenary-ai.onrender.com";
    }
  }

  // Server-side production fallback
  if (process.env.NODE_ENV === "production" && !process.env.NEXT_PUBLIC_API_URL) {
    return "https://plenary-ai.onrender.com";
  }

  return "http://localhost:8000";
};

export const API_BASE = getApiBaseUrl();

export const api = axios.create({
  baseURL: API_BASE,
  headers: { "Content-Type": "application/json" },
});


// ── Request Interceptor: inject JWT ─────────────────────────────────────────
api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = getCookie("planery_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// ── Response Interceptor: handle 401 ────────────────────────────────────────
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      if (typeof window !== "undefined") {
        const url = error.config?.url || "";
        const pathname = window.location.pathname || "";
        const isAuthRequest =
          url.includes("/login") ||
          url.includes("/register") ||
          url.includes("/auth/login") ||
          url.includes("/auth/register");
        const isAuthPage =
          pathname.startsWith("/login") ||
          pathname.startsWith("/register") ||
          pathname.startsWith("/forgot-password");

        // Clear invalid token cookies/storage
        deleteCookie("planery_token");
        sessionStorage.removeItem("planery_user");

        // Only redirect to /login if user is on a protected route and session expired
        if (!isAuthRequest && !isAuthPage) {
          window.location.href = "/login";
        }
      }
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const detail = error.response?.data?.detail;

    if (typeof detail === "string") return detail;
    if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg;

    const dataMessage = error.response?.data?.message;
    if (typeof dataMessage === "string") return dataMessage;

    // Cloud cold start or reverse proxy gateway errors (e.g. Render free tier spinning up)
    if (status === 502 || status === 503 || status === 504) {
      return "The backend server is temporarily waking up or restarting. Please try again in a moment.";
    }

    if (status === 500) {
      return "An unexpected server error occurred. Please try again later.";
    }

    // Connection aborted or timeout
    if (error.code === "ECONNABORTED" || error.message.toLowerCase().includes("timeout")) {
      return "Connection timed out. The server took too long to respond. Please try again.";
    }

    // Network disconnection or DNS resolution failure
    if (error.message === "Network Error" || (!error.response && error.request)) {
      return "Unable to connect to the backend server. Please check your internet connection.";
    }

    return error.message || "An error occurred";
  }
  if (error instanceof Error) return error.message;
  return "An unexpected error occurred";
}
