"use client";

import Link from "next/link";
import { ArrowLeft, KeyRound } from "lucide-react";

export default function ForgotPasswordPage() {
  return (
    <div className="animate-fade-up w-full max-w-[440px] flex flex-col justify-center">
      {/* Outer Executive Card Container with Light & Dark Shadows */}
      <div className="w-full rounded-2xl p-[1px] bg-gradient-to-b from-amber-600/20 via-amber-200/50 to-stone-200/60 dark:from-amber-500/30 dark:via-stone-800/60 dark:to-stone-800/20 shadow-[0_20px_50px_rgba(180,83,9,0.07),0_4px_16px_rgba(0,0,0,0.03)] dark:shadow-[0_16px_50px_rgba(0,0,0,0.6),0_0_30px_rgba(185,28,28,0.12)] transition-colors">
        {/* Glass Card Surface */}
        <div className="relative rounded-[15px] bg-white/95 dark:bg-[#171412]/95 backdrop-blur-2xl border border-[#f5e8d2] dark:border-stone-800/80 p-7 sm:p-9 flex flex-col justify-between overflow-hidden shadow-2xl text-center transition-colors">
          {/* Subtle Top Radial Glow */}
          <div className="pointer-events-none absolute -top-14 left-1/2 -translate-x-1/2 h-28 w-64 rounded-full bg-amber-500/10 dark:bg-amber-600/10 blur-2xl" />

          <div>
            {/* Plenary AI Executive Brand Mark */}
            <div className="flex justify-center mb-3">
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

            <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-[10px] font-mono uppercase tracking-widest text-amber-800 dark:text-amber-400 font-semibold mb-2">
              Executive Suite
            </div>

            <div className="flex justify-center mb-3">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-400">
                <KeyRound size={13} />
                <span>Password Recovery</span>
              </div>
            </div>

            <h1 className="font-serif font-bold text-2xl text-stone-900 dark:text-white tracking-tight mb-2">
              Coming Soon
            </h1>

            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed max-w-sm mx-auto mb-7 font-sans">
              Self-service password reset is currently under development. Please contact your workspace administrator or return to sign in.
            </p>
          </div>

          <Link
            href="/login"
            className="w-full h-11 rounded-xl bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#b91c1c] hover:to-[#d97706] text-white font-semibold text-sm shadow-lg shadow-red-950/20 dark:shadow-red-950/40 hover:shadow-red-950/50 border border-amber-500/30 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
