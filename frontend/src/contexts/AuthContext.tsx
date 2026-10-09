"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import { api, getErrorMessage } from "@/lib/api";
import { authService } from "@/services/authService";
import { User, UserCreate, UserLogin } from "@/types";
import Toast, { ToastType } from "@/components/ui/toast";

import { getCookie, setCookie, deleteCookie } from "@/lib/cookies";

interface ToastState {
  message: string;
  type: ToastType;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (credentials: UserLogin) => Promise<void>;
  register: (data: UserCreate) => Promise<void>;
  logout: () => void;
  showToast: (message: string, type?: ToastType) => void;
  refreshUser: () => Promise<void>;
  updateUser: (updated: Partial<User>) => void;
  setSessionFromToken: (token: string, userProfile?: User) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, type: ToastType = "error") => {
    setToast({ message, type });
  }, []);

  const hideToast = useCallback(() => {
    setToast(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.get<User>("/me");
      setUser(res.data);
      sessionStorage.setItem("planery_user", JSON.stringify(res.data));
    } catch {
      // ignore
    }
  }, []);

  const updateUser = useCallback((updated: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return null;
      const next = { ...prev, ...updated };
      sessionStorage.setItem("planery_user", JSON.stringify(next));
      return next;
    });
  }, []);

  // On mount — restore session from cookies & sessionStorage
  useEffect(() => {
    const storedToken = getCookie("planery_token");
    const storedUser = sessionStorage.getItem("planery_user");
    if (storedToken) {
      setToken(storedToken);
      if (storedUser) {
        try {
          const parsed = JSON.parse(storedUser);
          setUser(parsed);
          setIsLoading(false); // Instant mount without white screen
        } catch {
          sessionStorage.removeItem("planery_user");
        }
      }
      // Revalidate token in the background with backend via /me
      api
        .get<User>("/me", {
          headers: { Authorization: `Bearer ${storedToken}` },
        })
        .then((res) => {
          setUser(res.data);
          sessionStorage.setItem("planery_user", JSON.stringify(res.data));
        })
        .catch(() => {
          // Token is expired or invalid
          deleteCookie("planery_token");
          sessionStorage.removeItem("planery_user");
          setToken(null);
          setUser(null);
        })
        .finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
  }, []);

  const login = useCallback(async (credentials: UserLogin) => {
    try {
      const data = await authService.login(credentials);
      const { access_token, user: embeddedUser } = data;

      setCookie("planery_token", access_token, 7); // Store token in cookie for 7 days
      setToken(access_token);

      // Use embedded profile if returned (single round-trip); fallback to /me
      const profile = embeddedUser || (await authService.getCurrentUser(access_token));
      setUser(profile);
      sessionStorage.setItem("planery_user", JSON.stringify(profile));
      showToast("Welcome back! Signed in successfully.", "success");
    } catch (err) {
      const message = getErrorMessage(err);
      showToast(message, "error");
      throw err;
    }
  }, [showToast]);

  const register = useCallback(async (userData: UserCreate) => {
    try {
      // Register user
      await authService.register(userData);
      showToast("Account created successfully! Please verify your email.", "success");
    } catch (err) {
      const message = getErrorMessage(err);
      showToast(message, "error");
      throw err;
    }
  }, [showToast]);

  const setSessionFromToken = useCallback(
    async (newToken: string, userProfile?: User) => {
      try {
        setCookie("planery_token", newToken, 7);
        setToken(newToken);

        const profile = userProfile || (await authService.getCurrentUser(newToken));
        setUser(profile);
        sessionStorage.setItem("planery_user", JSON.stringify(profile));
        showToast("Signed in successfully! Welcome to Plenary AI.", "success");
      } catch (err) {
        const message = getErrorMessage(err);
        showToast(message, "error");
        throw err;
      }
    },
    [showToast]
  );

  const logout = useCallback(() => {
    deleteCookie("planery_token");
    sessionStorage.removeItem("planery_user");
    setToken(null);
    setUser(null);
    window.location.href = "/login";
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!token && !!user,
        login,
        register,
        logout,
        showToast,
        refreshUser,
        updateUser,
        setSessionFromToken,
      }}
    >
      {children}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={hideToast}
        />
      )}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
