"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { authService } from "@/services/authService";
import { getErrorMessage } from "@/lib/api";
import { Loader2, AlertCircle, CheckCircle2, ArrowRight } from "lucide-react";

function CallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSessionFromToken } = useAuth();

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function processCallback() {
      const errorParam = searchParams.get("error");
      const errorDesc = searchParams.get("error_description");
      if (errorParam) {
        if (!isMounted) return;
        setStatus("error");
        setErrorMessage(errorDesc || errorParam || "Authentication was denied or cancelled.");
        return;
      }

      // Case 1: Backend redirected directly with JWT access token
      const token = searchParams.get("token");
      if (token) {
        try {
          await setSessionFromToken(token);
          if (!isMounted) return;
          setStatus("success");
          setTimeout(() => {
            router.replace("/dashboard");
          }, 600);
        } catch (err) {
          if (!isMounted) return;
          setStatus("error");
          setErrorMessage(getErrorMessage(err));
        }
        return;
      }

      // Case 2: Provider returned code + state (frontend exchange)
      const code = searchParams.get("code");
      const state = searchParams.get("state");
      if (code && state) {
        const storedState = sessionStorage.getItem("oauth_state");
        const storedProvider = sessionStorage.getItem("oauth_provider");
        const provider = searchParams.get("provider") || storedProvider || "google";

        // Validate CSRF state token if stored
        if (storedState && storedState !== state) {
          if (!isMounted) return;
          setStatus("error");
          setErrorMessage("Security check failed (OAuth state mismatch). Please try signing in again.");
          return;
        }

        try {
          let res;
          if (provider === "github") {
            res = await authService.handleGithubCallback(code, state);
          } else {
            res = await authService.handleGoogleCallback(code, state);
          }

          sessionStorage.removeItem("oauth_state");
          sessionStorage.removeItem("oauth_provider");

          await setSessionFromToken(res.access_token, res.user);
          if (!isMounted) return;
          setStatus("success");
          setTimeout(() => {
            router.replace("/dashboard");
          }, 600);
        } catch (err) {
          if (!isMounted) return;
          setStatus("error");
          setErrorMessage(getErrorMessage(err));
        }
        return;
      }

      // No token or code received
      if (!isMounted) return;
      setStatus("error");
      setErrorMessage("No authentication credentials received. Please sign in again.");
    }

    processCallback();

    return () => {
      isMounted = false;
    };
  }, [searchParams, router, setSessionFromToken]);

  return (
    <div className="animate-fade-up w-full max-w-[440px] flex flex-col justify-center">
      <div className="w-full rounded-2xl p-[1px] bg-gradient-to-b from-amber-600/20 via-amber-200/50 to-stone-200/60 dark:from-amber-500/25 dark:via-white/10 dark:to-white/5 shadow-[0_20px_50px_rgba(180,83,9,0.07)] dark:shadow-[0_16px_50px_rgba(0,0,0,0.8)] transition-colors">
        <div className="relative rounded-[15px] bg-white/95 dark:bg-[#11141e]/95 backdrop-blur-2xl border border-[#f5e8d2] dark:border-white/10 p-7 sm:p-9 flex flex-col justify-between overflow-hidden shadow-2xl text-center transition-colors">
          <div className="pointer-events-none absolute -top-14 left-1/2 -translate-x-1/2 h-28 w-64 rounded-full bg-amber-500/10 dark:bg-amber-500/15 blur-2xl" />

          {/* Header Brand */}
          <div className="flex justify-center mb-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#9b2c2c] via-[#7f1d1d] to-[#b45309] border border-amber-500/40 flex items-center justify-center p-2.5 shadow-lg shadow-red-950/30">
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

          <div className="inline-flex self-center items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-[10px] font-mono uppercase tracking-widest text-amber-800 dark:text-amber-400 font-semibold mb-3">
            Executive Security Bridge
          </div>

          {/* Loading State */}
          {status === "loading" && (
            <div className="py-6 flex flex-col items-center">
              <Loader2 className="h-9 w-9 text-amber-600 dark:text-amber-400 animate-spin mb-4" />
              <h2 className="font-serif font-bold text-xl text-stone-900 dark:text-white tracking-tight mb-1.5">
                Authenticating
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400 max-w-xs font-sans">
                Finalizing your secure session and connecting to your workspace...
              </p>
            </div>
          )}

          {/* Success State */}
          {status === "success" && (
            <div className="py-6 flex flex-col items-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-600 dark:text-emerald-400 mb-3 animate-in zoom-in duration-200" />
              <h2 className="font-serif font-bold text-xl text-stone-900 dark:text-white tracking-tight mb-1.5">
                Welcome to Plenary AI
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400 max-w-xs font-sans mb-5">
                Authentication verified. Redirecting into your executive dashboard...
              </p>
              <button
                type="button"
                onClick={() => router.replace("/dashboard")}
                className="w-full h-10 rounded-xl bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] text-white font-semibold text-xs shadow-md border border-amber-500/30 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Continue to Dashboard</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Error State */}
          {status === "error" && (
            <div className="py-4 flex flex-col items-center">
              <AlertCircle className="h-10 w-10 text-rose-600 dark:text-rose-400 mb-3" />
              <h2 className="font-serif font-bold text-xl text-stone-900 dark:text-white tracking-tight mb-2">
                Sign In Failed
              </h2>
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 dark:bg-rose-950/50 p-3 text-xs font-medium text-rose-700 dark:text-rose-300 w-full mb-5 text-center">
                {errorMessage}
              </div>
              <Link
                href="/login"
                className="w-full h-11 rounded-xl bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#b91c1c] hover:to-[#d97706] text-white font-semibold text-sm shadow-md border border-amber-500/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Return to Sign In</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function OAuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col items-center justify-center p-8">
          <Loader2 className="h-8 w-8 text-amber-500 animate-spin" />
        </div>
      }
    >
      <CallbackContent />
    </Suspense>
  );
}
