"use client";

import React from "react";
import { Loader2 } from "lucide-react";

interface SocialAuthButtonsProps {
  disabled?: boolean;
  loadingProvider?: "google" | "github" | null;
  onGoogleClick: () => void;
  onGithubClick: () => void;
  actionText?: "Continue" | "Sign in" | "Sign up";
}

export default function SocialAuthButtons({
  disabled = false,
  loadingProvider = null,
  onGoogleClick,
  onGithubClick,
  actionText = "Continue",
}: SocialAuthButtonsProps) {
  const isGoogleLoading = loadingProvider === "google";
  const isGithubLoading = loadingProvider === "github";
  const anyLoading = isGoogleLoading || isGithubLoading;

  return (
    <div className="space-y-2.5 w-full">
      {/* Google Button */}
      <button
        id="btn-auth-google"
        type="button"
        disabled={disabled || anyLoading}
        onClick={onGoogleClick}
        className="w-full h-11 rounded-xl bg-[#f8f5f2] dark:bg-stone-900/90 hover:bg-[#efe8e0] dark:hover:bg-stone-800/90 border border-[#e8ded5] dark:border-stone-800 hover:border-amber-500/40 dark:hover:border-amber-500/40 text-stone-800 dark:text-stone-200 text-xs font-semibold shadow-sm transition-all flex items-center justify-center gap-3 cursor-pointer active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed group"
      >
        {isGoogleLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-amber-600 dark:text-amber-400" />
            <span>Connecting to Google...</span>
          </>
        ) : (
          <>
            <svg
              className="h-4 w-4 shrink-0 transition-transform group-hover:scale-105"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>{actionText} with Google</span>
          </>
        )}
      </button>

      {/* GitHub Button */}
      <button
        id="btn-auth-github"
        type="button"
        disabled={disabled || anyLoading}
        onClick={onGithubClick}
        className="w-full h-11 rounded-xl bg-[#f8f5f2] dark:bg-stone-900/90 hover:bg-[#efe8e0] dark:hover:bg-stone-800/90 border border-[#e8ded5] dark:border-stone-800 hover:border-amber-500/40 dark:hover:border-amber-500/40 text-stone-800 dark:text-stone-200 text-xs font-semibold shadow-sm transition-all flex items-center justify-center gap-3 cursor-pointer active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed group"
      >
        {isGithubLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-amber-600 dark:text-amber-400" />
            <span>Connecting to GitHub...</span>
          </>
        ) : (
          <>
            <svg
              className="h-4 w-4 shrink-0 fill-current text-stone-900 dark:text-stone-100 transition-transform group-hover:scale-105"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
              />
            </svg>
            <span>{actionText} with GitHub</span>
          </>
        )}
      </button>
    </div>
  );
}
