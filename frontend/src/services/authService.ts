import { api } from "@/lib/api";
import {
  User,
  UserCreate,
  UserLogin,
  AuthResponse,
  OAuthLoginResponse,
  OAuthCallbackResponse,
  ResendVerificationRequest,
} from "@/types";

/**
 * Service encapsulating authentication API requests.
 */
export const authService = {
  /**
   * Log in user with email & password.
   * Supports /auth/login (or /login fallback)
   */
  async login(credentials: UserLogin): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>("/login", credentials);
    return response.data;
  },

  /**
   * Register a new user account.
   * Supports /register (or /auth/register)
   */
  async register(data: UserCreate): Promise<User> {
    const response = await api.post<User>("/register", data);
    return response.data;
  },

  /**
   * Retrieve current authenticated user profile.
   * Accepts optional custom JWT token header.
   */
  async getCurrentUser(token?: string): Promise<User> {
    const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
    const response = await api.get<User>("/me", { headers });
    return response.data;
  },

  /**
   * Fetch Google OAuth authorization URL and CSRF state token.
   */
  async getGoogleAuthUrl(): Promise<OAuthLoginResponse> {
    const response = await api.get<OAuthLoginResponse>("/auth/google/login");
    return response.data;
  },

  /**
   * Fetch GitHub OAuth authorization URL and CSRF state token.
   */
  async getGithubAuthUrl(): Promise<OAuthLoginResponse> {
    const response = await api.get<OAuthLoginResponse>("/auth/github/login");
    return response.data;
  },

  /**
   * Exchange Google authorization code for JWT token and user profile.
   */
  async handleGoogleCallback(code: string, state: string): Promise<OAuthCallbackResponse> {
    const response = await api.get<OAuthCallbackResponse>("/auth/google/callback", {
      params: { code, state },
    });
    return response.data;
  },

  /**
   * Exchange GitHub authorization code for JWT token and user profile.
   */
  async handleGithubCallback(code: string, state: string): Promise<OAuthCallbackResponse> {
    const response = await api.get<OAuthCallbackResponse>("/auth/github/callback", {
      params: { code, state },
    });
    return response.data;
  },

  /**
   * Verify email address using the one-time token from the verification link.
   */
  async verifyEmail(token: string): Promise<{ message: string; email?: string }> {
    const response = await api.get<{ message: string; email?: string }>("/auth/verify-email", {
      params: { token },
    });
    return response.data;
  },

  /**
   * Resend the verification email to a given address.
   */
  async resendVerification(email: string): Promise<{ message: string }> {
    const payload: ResendVerificationRequest = { email };
    const response = await api.post<{ message: string }>("/auth/resend-verification", payload);
    return response.data;
  },

  /**
   * Ultra-lightweight ping to FastAPI /health endpoint.
   * Does NOT depend on Celery, Redis, or GPU workers.
   * Returns true if backend responds with HTTP 200 and { status: "ok" } (or 200 OK).
   */
  async checkHealth(timeoutMs = 6000): Promise<boolean> {
    try {
      const response = await api.get<{ status?: string }>("/health", {
        timeout: timeoutMs,
      });
      return response.status === 200 && (response.data?.status === "ok" || !!response.data);
    } catch {
      return false;
    }
  },

  /**
   * Bounded retry loop waiting for backend /health to return healthy.
   * Useful when Render backend is cold-starting.
   * Defaults to 60s timeout with 2.5s retry interval.
   */
  async waitForBackendHealth(options?: {
    maxTimeoutMs?: number;
    intervalMs?: number;
    onAttempt?: (attempt: number, elapsedMs: number) => void;
    signal?: AbortSignal;
  }): Promise<boolean> {
    const maxTimeoutMs = options?.maxTimeoutMs ?? 60000;
    const intervalMs = options?.intervalMs ?? 2500;
    const startTime = Date.now();
    let attempt = 0;

    while (Date.now() - startTime < maxTimeoutMs) {
      if (options?.signal?.aborted) return false;
      attempt++;
      if (options?.onAttempt) {
        options.onAttempt(attempt, Date.now() - startTime);
      }

      const isHealthy = await authService.checkHealth(Math.min(intervalMs * 2, 7000));
      if (isHealthy) {
        return true;
      }

      if (options?.signal?.aborted) return false;

      const elapsed = Date.now() - startTime;
      const remaining = maxTimeoutMs - elapsed;
      if (remaining <= 0) break;

      await new Promise((resolve) => setTimeout(resolve, Math.min(intervalMs, remaining)));
    }

    return false;
  },
};

export default authService;

