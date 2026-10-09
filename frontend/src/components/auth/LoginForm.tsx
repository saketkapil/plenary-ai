"use client";

import { useState, useEffect, useRef, FormEvent, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { getErrorMessage } from "@/lib/api";
import { authService } from "@/services/authService";
import { validateLoginForm } from "@/utils/validation";
import SocialAuthButtons from "@/components/auth/SocialAuthButtons";
import {
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Lock,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Send,
} from "lucide-react";

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<"google" | "github" | null>(null);
  const [isWakingUp, setIsWakingUp] = useState(false);
  const [wakeUpElapsed, setWakeUpElapsed] = useState(0);
  const [backendStatus, setBackendStatus] = useState<"unknown" | "checking" | "ready" | "waking">("unknown");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState("");
  const [successBanner, setSuccessBanner] = useState("");
  const [isUnverified, setIsUnverified] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState("");

  const isSubmittingRef = useRef(false);
  const initialPingRef = useRef<Promise<boolean> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const backgroundRetryTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Inspect query params for error or verified message
  useEffect(() => {
    const errorParam = searchParams.get("error");
    if (errorParam) {
      setGeneralError(decodeURIComponent(errorParam));
    }
    const verifiedParam = searchParams.get("verified");
    if (verifiedParam === "true") {
      setSuccessBanner("Email verified successfully! You can now sign in.");
    }
  }, [searchParams]);

  // Pre-warm backend immediately when the user visits the login page
  useEffect(() => {
    let isMounted = true;
    const abortCtrl = new AbortController();
    abortControllerRef.current = abortCtrl;

    setBackendStatus("checking");

    // Ping /health to start container warm-up if asleep
    const pingPromise = authService.checkHealth(7000);
    initialPingRef.current = pingPromise;

    pingPromise
      .then((healthy) => {
        if (!isMounted) return;
        if (healthy) {
          setBackendStatus("ready");
        } else {
          setBackendStatus("waking");
          // Quiet background polling: keep waking backend while user types credentials
          let retryCount = 0;
          const retry = () => {
            if (!isMounted || retryCount >= 15) return;
            retryCount++;
            authService.checkHealth(5000).then((isOk) => {
              if (!isMounted) return;
              if (isOk) {
                setBackendStatus("ready");
              } else {
                backgroundRetryTimerRef.current = setTimeout(retry, 3500);
              }
            });
          };
          backgroundRetryTimerRef.current = setTimeout(retry, 3500);
        }
      })
      .catch(() => {
        if (isMounted) setBackendStatus("waking");
      });

    return () => {
      isMounted = false;
      abortCtrl.abort();
      if (backgroundRetryTimerRef.current) {
        clearTimeout(backgroundRetryTimerRef.current);
      }
    };
  }, []);

  /**
   * Helper to ensure backend is ready before executing auth actions.
   * Uses bounded retry strategy if the backend is currently cold/waking.
   */
  const ensureBackendReady = async (): Promise<boolean> => {
    if (backendStatus === "ready") {
      return true;
    }

    setIsWakingUp(true);
    setWakeUpElapsed(0);

    const timerStart = Date.now();
    const elapsedInterval = setInterval(() => {
      setWakeUpElapsed(Math.floor((Date.now() - timerStart) / 1000));
    }, 1000);

    try {
      // 1. If the initial mount ping is still pending, await it first
      let isHealthy = false;
      if (initialPingRef.current) {
        isHealthy = await initialPingRef.current;
      }

      // 2. If not yet healthy, perform short bounded retry strategy
      if (!isHealthy) {
        isHealthy = await authService.waitForBackendHealth({
          maxTimeoutMs: 60000,
          intervalMs: 2500,
          signal: abortControllerRef.current?.signal,
        });
      }

      clearInterval(elapsedInterval);

      if (isHealthy) {
        setBackendStatus("ready");
        setIsWakingUp(false);
        return true;
      } else {
        setIsWakingUp(false);
        return false;
      }
    } catch {
      clearInterval(elapsedInterval);
      setIsWakingUp(false);
      return false;
    }
  };

  // Google OAuth Login
  const handleGoogleLogin = async () => {
    if (isLoading || oauthLoading || isSubmittingRef.current) return;
    setGeneralError("");
    setSuccessBanner("");
    setOauthLoading("google");

    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setGeneralError("The backend server took too long to wake up. Please try again.");
        setOauthLoading(null);
        return;
      }

      const { url, state } = await authService.getGoogleAuthUrl();
      sessionStorage.setItem("oauth_state", state);
      sessionStorage.setItem("oauth_provider", "google");
      window.location.href = url;
    } catch (err) {
      setGeneralError(getErrorMessage(err));
      setOauthLoading(null);
      setIsWakingUp(false);
    }
  };

  // GitHub OAuth Login
  const handleGithubLogin = async () => {
    if (isLoading || oauthLoading || isSubmittingRef.current) return;
    setGeneralError("");
    setSuccessBanner("");
    setOauthLoading("github");

    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setGeneralError("The backend server took too long to wake up. Please try again.");
        setOauthLoading(null);
        return;
      }

      const { url, state } = await authService.getGithubAuthUrl();
      sessionStorage.setItem("oauth_state", state);
      sessionStorage.setItem("oauth_provider", "github");
      window.location.href = url;
    } catch (err) {
      setGeneralError(getErrorMessage(err));
      setOauthLoading(null);
      setIsWakingUp(false);
    }
  };

  // Email/Password Submit
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || isLoading) return;

    setGeneralError("");
    setSuccessBanner("");
    setIsUnverified(false);
    setResendSuccess("");
    setErrors({});

    const validation = validateLoginForm(email, password);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    isSubmittingRef.current = true;
    setIsLoading(true);

    try {
      // If backend is still waking up, wait with short bounded retries
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setGeneralError(
          "The backend server took too long to wake up. Please check your internet connection and try again."
        );
        setIsLoading(false);
        isSubmittingRef.current = false;
        return;
      }

      // Backend confirmed healthy — continue login automatically (single request, no duplicates)
      await login({ email: email.trim(), password });
      router.replace("/dashboard");
    } catch (err: unknown) {
      const msg = getErrorMessage(err);
      setGeneralError(msg);

      // Check if account is unverified (403 from backend)
      if (
        msg.toLowerCase().includes("not verified") ||
        msg.toLowerCase().includes("unverified") ||
        msg.toLowerCase().includes("inbox")
      ) {
        setIsUnverified(true);
      }
    } finally {
      setIsWakingUp(false);
      setIsLoading(false);
      isSubmittingRef.current = false;
    }
  };

  // Resend verification email
  const handleResendVerification = async () => {
    if (!email.trim()) {
      setGeneralError("Please enter your email address to resend verification.");
      return;
    }
    setIsResending(true);
    try {
      const res = await authService.resendVerification(email.trim());
      setResendSuccess(
        res.message || "A new verification email has been dispatched. Please check your inbox."
      );
    } catch (err) {
      setGeneralError(getErrorMessage(err));
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="animate-fade-up w-full max-w-[440px] flex flex-col justify-center">
      {/* Outer Executive Card Container with Light & Dark Shadows */}
      <div className="w-full rounded-2xl p-[1px] bg-gradient-to-b from-amber-600/20 via-amber-200/50 to-stone-200/60 dark:from-amber-500/25 dark:via-white/10 dark:to-white/5 shadow-[0_20px_50px_rgba(180,83,9,0.07),0_4px_16px_rgba(0,0,0,0.03)] dark:shadow-[0_16px_50px_rgba(0,0,0,0.8),0_0_30px_rgba(217,119,6,0.10)] transition-colors">
        {/* Glass Card Surface */}
        <div className="relative rounded-[15px] bg-white/95 dark:bg-[#11141e]/95 backdrop-blur-2xl border border-[#f5e8d2] dark:border-white/10 p-7 sm:p-9 flex flex-col justify-between overflow-hidden shadow-2xl transition-colors">
          {/* Subtle Top Radial Glow */}
          <div className="pointer-events-none absolute -top-14 left-1/2 -translate-x-1/2 h-28 w-64 rounded-full bg-amber-500/10 dark:bg-amber-500/15 blur-2xl" />

          <div>
            {/* Brand Logo & Header */}
            <div className="text-center mb-5">
              <div className="flex justify-center mb-2.5">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#9b2c2c] via-[#7f1d1d] to-[#b45309] border border-amber-500/40 flex items-center justify-center p-2.5 shadow-lg shadow-red-950/30 transition-transform hover:scale-105 duration-200">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-6 h-6 text-amber-300 drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
                  >
                    <path
                      d="M4 10V14M8 6V18M12 3V21M16 7V17M20 11V13"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle cx="18" cy="5" r="1.5" fill="#fef3c7" />
                  </svg>
                </div>
              </div>

              <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-[10px] font-mono uppercase tracking-widest text-amber-800 dark:text-amber-400 font-semibold mb-1.5">
                Executive Suite
              </div>

              <h1 className="font-serif font-bold text-2xl text-stone-900 dark:text-white tracking-tight">
                Welcome back
              </h1>
              <p className="text-xs text-stone-600 dark:text-stone-400 mt-1 font-sans">
                Sign in to your Plenary AI workspace
              </p>
            </div>

            {/* Success Banner */}
            {successBanner && (
              <div
                role="status"
                className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 dark:bg-emerald-950/50 p-3 text-center text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-2 shadow-sm animate-in fade-in duration-200"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{successBanner}</span>
              </div>
            )}

            {/* Error Banner */}
            {generalError && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 dark:bg-rose-950/50 p-3 text-center text-xs font-medium text-rose-700 dark:text-rose-300 flex flex-col items-center justify-center gap-2 shadow-sm animate-in fade-in slide-in-from-top-1 duration-200"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>{generalError}</span>
                </div>
                {isUnverified && (
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={isResending}
                    className="mt-1 text-xs font-semibold text-amber-800 dark:text-amber-300 underline hover:no-underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {isResending ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Send className="h-3 w-3" />
                    )}
                    <span>Resend verification email</span>
                  </button>
                )}
              </div>
            )}

            {/* Resend Success Message */}
            {resendSuccess && (
              <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-center text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {resendSuccess}
              </div>
            )}

            {/* Social OAuth Buttons */}
            <SocialAuthButtons
              disabled={isLoading || !!oauthLoading}
              loadingProvider={oauthLoading}
              onGoogleClick={handleGoogleLogin}
              onGithubClick={handleGithubLogin}
              actionText="Continue"
            />

            {/* Sleek Executive Divider */}
            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#e8ded5] dark:border-stone-800" />
              </div>
              <div className="relative flex justify-center text-[11px] uppercase tracking-wider text-stone-500 dark:text-stone-400">
                <span className="bg-white/95 dark:bg-[#11141e]/95 px-3 font-medium">
                  Or continue with email
                </span>
              </div>
            </div>

            {/* Email / Password Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Email Field */}
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1"
                >
                  Work Email
                </label>
                <div className="relative group">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400 dark:text-stone-500 group-focus-within:text-amber-700 dark:group-focus-within:text-amber-400 pointer-events-none transition-colors" />
                  <input
                    id="login-email"
                    type="email"
                    disabled={isLoading || !!oauthLoading}
                    placeholder="name@company.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors((prev) => ({ ...prev, email: "" }));
                      if (generalError) setGeneralError("");
                    }}
                    className={`w-full h-10.5 rounded-xl bg-[#f8f5f2] dark:bg-stone-900/90 border ${
                      errors.email || generalError
                        ? "border-rose-500/60 focus:border-rose-500 focus:ring-rose-500/20"
                        : "border-[#e8ded5] dark:border-stone-800 focus:border-amber-600 dark:focus:border-amber-500/70 focus:ring-amber-500/20"
                    } pl-10 pr-4 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 outline-none focus:bg-white dark:focus:bg-stone-900 focus:ring-2 transition-all shadow-inner disabled:opacity-70`}
                  />
                </div>
                {errors.email && (
                  <p className="text-rose-600 dark:text-rose-400 text-xs mt-1 ml-1 font-medium">
                    {errors.email}
                  </p>
                )}
              </div>

              {/* Password Field */}
              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1"
                >
                  Password
                </label>
                <div className="relative group">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400 dark:text-stone-500 group-focus-within:text-amber-700 dark:group-focus-within:text-amber-400 pointer-events-none transition-colors" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    disabled={isLoading || !!oauthLoading}
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors((prev) => ({ ...prev, password: "" }));
                      if (generalError) setGeneralError("");
                    }}
                    className={`w-full h-10.5 rounded-xl bg-[#f8f5f2] dark:bg-stone-900/90 border ${
                      errors.password || generalError
                        ? "border-rose-500/60 focus:border-rose-500 focus:ring-rose-500/20"
                        : "border-[#e8ded5] dark:border-stone-800 focus:border-amber-600 dark:focus:border-amber-500/70 focus:ring-amber-500/20"
                    } pl-10 pr-10 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 outline-none focus:bg-white dark:focus:bg-stone-900 focus:ring-2 transition-all shadow-inner disabled:opacity-70`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 dark:text-stone-500 dark:hover:text-stone-300 p-1 cursor-pointer transition-colors"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-rose-600 dark:text-rose-400 text-xs mt-1 ml-1 font-medium">
                    {errors.password}
                  </p>
                )}
              </div>

              {/* Remember Me & Forgot Password */}
              <div className="flex items-center justify-between text-xs text-stone-600 dark:text-stone-400 pt-0.5">
                <label className="flex items-center gap-2 cursor-pointer select-none group">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="accent-amber-600 h-3.5 w-3.5 rounded cursor-pointer border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                  <span className="group-hover:text-stone-900 dark:group-hover:text-stone-300 transition-colors">
                    Remember me
                  </span>
                </label>

                <Link
                  href="/forgot-password"
                  className="text-amber-700 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-300 font-medium transition-colors hover:underline"
                >
                  Forgot password?
                </Link>
              </div>

              {/* Submit Button */}
              <button
                id="login-submit"
                type="submit"
                disabled={isLoading || !!oauthLoading}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#b91c1c] hover:to-[#d97706] text-white font-semibold text-sm shadow-lg shadow-red-950/20 dark:shadow-red-950/40 hover:shadow-red-950/50 border border-amber-500/30 transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer active:scale-[0.99] mt-2"
              >
                {isWakingUp ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-amber-200" />
                    <span>Waking up backend... {wakeUpElapsed > 0 ? `(${wakeUpElapsed}s)` : ""}</span>
                  </>
                ) : isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-amber-200" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <span>Sign In</span>
                )}
              </button>

              {/* Waking Up Indicator & Progress */}
              {isWakingUp ? (
                <div
                  role="status"
                  className="mt-3 rounded-xl border border-amber-500/35 bg-amber-500/10 dark:bg-amber-950/45 p-3 flex flex-col gap-1.5 shadow-sm animate-in fade-in slide-in-from-top-1 duration-200"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                    <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 animate-spin" style={{ animationDuration: "3s" }} />
                    <span>Waking up cloud backend...</span>
                    {wakeUpElapsed > 0 && (
                      <span className="ml-auto font-mono text-[11px] text-amber-700/90 dark:text-amber-400/90">
                        {wakeUpElapsed}s
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-600 dark:text-stone-300/90 leading-relaxed font-sans pl-6">
                    Cloud servers take 20–40s to wake from sleep. Resuming your sign-in automatically as soon as ready.
                  </p>
                  <div className="w-full bg-amber-500/20 dark:bg-amber-500/15 rounded-full h-1 mt-1 overflow-hidden">
                    <div className="bg-gradient-to-r from-amber-600 to-amber-300 h-1 rounded-full animate-pulse w-full" />
                  </div>
                </div>
              ) : backendStatus === "waking" && !isLoading ? (
                <div className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] text-amber-700/80 dark:text-amber-400/80 font-mono text-center">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                  <span>Pre-warming backend in background...</span>
                </div>
              ) : null}
            </form>
          </div>

          {/* Footer Link */}
          <p className="text-center text-xs text-stone-600 dark:text-stone-400 mt-5">
            Don&apos;t have an account?{" "}
            <Link
              href="/register"
              className="text-amber-700 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-300 font-semibold ml-1 transition-colors hover:underline"
            >
              Create account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginForm() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col items-center justify-center p-8">
          <Loader2 className="h-8 w-8 text-amber-500 animate-spin" />
        </div>
      }
    >
      <LoginFormInner />
    </Suspense>
  );
}
