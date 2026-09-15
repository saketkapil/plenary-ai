"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, KeyRound } from "lucide-react";

export default function ForgotPasswordPage() {
  return (
    <div className="animate-fade-up w-full max-w-[500px] flex flex-col justify-center">
      {/* Outer rounded square glow container */}
      <div className="w-full rounded-[32px] p-[1.5px] bg-gradient-to-b from-purple-500/40 via-purple-800/20 to-indigo-900/30 shadow-[0_0_60px_rgba(107,70,255,0.25)]">
        {/* Glass Card */}
        <div className="relative rounded-[30px] bg-[#120B29]/80 backdrop-blur-2xl border border-white/10 p-8 sm:p-10 flex flex-col justify-between overflow-hidden shadow-2xl text-center">
          {/* Top Radial Glow */}
          <div className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 h-36 w-72 rounded-full bg-purple-600/30 blur-3xl" />

          <div>
            {/* Logo */}
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 rounded-2xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center p-3 shadow-lg shadow-purple-500/20">
                <Image
                  src="/Logo.png"
                  alt="Plenary"
                  width={48}
                  height={48}
                  className="object-contain"
                />
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-full bg-purple-500/15 border border-purple-500/30 px-3.5 py-1 text-xs font-semibold text-purple-300 mb-4">
              <KeyRound size={15} />
              <span>Reset Password</span>
            </div>

            <h1 className="font-extrabold text-2xl sm:text-3xl text-white tracking-tight mb-2">
              Coming Soon
            </h1>

            <p className="text-sm text-slate-300 leading-relaxed max-w-sm mx-auto mb-8">
              Self-service password reset is currently under development. Please contact your workspace administrator or return to sign in.
            </p>
          </div>

          <Link
            href="/login"
            className="w-full h-12 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-purple-600/30 hover:shadow-purple-600/50 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
