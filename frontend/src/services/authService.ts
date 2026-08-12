import { api } from "@/lib/api";
import { User, UserCreate, UserLogin, AuthResponse } from "@/types";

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
   * Supports /register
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
};

export default authService;
