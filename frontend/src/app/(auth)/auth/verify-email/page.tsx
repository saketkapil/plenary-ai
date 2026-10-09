"use client";

import React, { useEffect, useState, Suspense, FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { authService } from "@/services/authService";
import { getErrorMessage } from "@/lib/api";
import { validateEmail } from "@/utils/validation";
import {
  Loader2,
  CheckCircle2,
  AlertCircle,
  Mail,
  Send,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const tokenParam = searchParams.get("token");
  const emailParam = searchParams.get("email") || "";
  const registeredParam = searchParams.get("registered") === "true";

  const [status, setStatus] = useState<"loading" | "success" | "error" | "registered" | "idle">(
    () => {
      if (tokenParam) return "loading";
      if (registeredParam) return "registered";
      return "idle";
    }
  );

  const [errorMessage, setErrorMessage] = useState("");
  const [resendEmail, setResendEmail] = useState(emailParam);
  const [resendError, setResendError] = useState("");
  const [resendSuccess, setResendSuccess] = useState("");
  const [isResending, setIsResending] = useState(false);

  // Auto-verify when token is in query string
  useEffect(() => {
    let isMounted = true;

    if (!tokenParam) {
      if (registeredParam) {
        setStatus("registered");
      } else {
        setStatus("idle");
      }
      return;
    }

    async function doVerify() {
      try {
        await authService.verifyEmail(tokenParam as string);
        if (!isMounted) return;
        setStatus("success");
      } catch (err) {
        if (!isMounted) return;
        setStatus("error");
        setErrorMessage(getErrorMessage(err));
      }
    }

    doVerify();

    return () => {
      isMounted = false;
    };
  }, [tokenParam, registeredParam]);

  const handleResend = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setResendError("");
    setResendSuccess("");

    const emailToUse = resendEmail.trim();
    const validationErr = validateEmail(emailToUse);
    if (validationErr) {
      setResendError(validationErr);
      return;
    }

    setIsResending(true);
    try {
      const res = await authService.resendVerification(emailToUse);
      setResendSuccess(
        res.message || "A fresh verification link has been sent to your email."
      );
    } catch (err) {
      setResendError(getErrorMessage(err));
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="animate-fade-up w-full max-w-[440px] flex flex-col justify-center">
      <div className="w-full rounded-2xl p-[1px] bg-gradient-to-b from-amber-600/20 via-amber-200/50 to-stone-200/60 dark:from-amber-500/25 dark:via-white/10 dark:to-white/5 shadow-[0_20px_50px_rgba(180,83,9,0.07)] dark:shadow-[0_16px_50px_rgba(0,0,0,0.8)] transition-colors">
        <div className="relative rounded-[15px] bg-white/95 dark:bg-[#11141e]/95 backdrop-blur-2xl border border-[#f5e8d2] dark:border-white/10 p-7 sm:p-9 flex flex-col justify-between overflow-hidden shadow-2xl text-center transition-colors">
          <div className="pointer-events-none absolute -top-14 left-1/2 -translate-x-1/2 h-28 w-64 rounded-full bg-amber-500/10 dark:bg-amber-500/15 blur-2xl" />

          {/* Top Brand Mark */}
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
            Account Activation
          </div>

          {/* ── State 1: Verifying token in progress ── */}
          {status === "loading" && (
            <div className="py-6 flex flex-col items-center">
              <Loader2 className="h-10 w-10 text-amber-600 dark:text-amber-400 animate-spin mb-4" />
              <h1 className="font-serif font-bold text-xl text-stone-900 dark:text-white tracking-tight mb-2">
                Verifying Email Address
              </h1>
              <p className="text-xs text-stone-600 dark:text-stone-400 font-sans max-w-xs">
                Authenticating your activation token with the security server...
              </p>
            </div>
          )}

          {/* ── State 2: Verification Successful ── */}
          {status === "success" && (
            <div className="py-4 flex flex-col items-center">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mb-4">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
              </div>
              <h1 className="font-serif font-bold text-xl text-stone-900 dark:text-white tracking-tight mb-2">
                Email Verified Successfully
              </h1>
              <p className="text-xs text-stone-600 dark:text-stone-400 font-sans max-w-sm mb-6 leading-relaxed">
                Your account is activated and in good standing. You can now sign in to your Plenary AI workspace.
              </p>
              <Link
                href="/login?verified=true"
                className="w-full h-11 rounded-xl bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#b91c1c] hover:to-[#d97706] text-white font-semibold text-sm shadow-md border border-amber-500/30 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
              >
                <span>Continue to Sign In</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}

          {/* ── State 3: Just registered, check inbox ── */}
          {status === "registered" && (
            <div className="py-3 flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mb-3.5">
                <Mail className="h-7 w-7 text-amber-700 dark:text-amber-400" />
              </div>

              <h1 className="font-serif font-bold text-xl text-stone-900 dark:text-white tracking-tight mb-1.5">
                Check Your Inbox
              </h1>

              <p className="text-xs text-stone-600 dark:text-stone-400 font-sans max-w-sm mb-3 leading-relaxed">
                We sent a secure activation link to:
              </p>

              {emailParam && (
                <div className="inline-block px-3 py-1 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs font-mono text-amber-800 dark:text-amber-300 font-semibold mb-4 break-all">
                  {emailParam}
                </div>
              )}

              <p className="text-[11px] text-stone-500 dark:text-stone-400 font-sans max-w-xs mb-5">
                Click the link in the email to activate your account. Links expire after 24 hours.
              </p>

              {/* Resend confirmation feedback */}
              {resendSuccess && (
                <div className="w-full mb-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  {resendSuccess}
                </div>
              )}
              {resendError && (
                <div className="w-full mb-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {resendError}
                </div>
              )}

              {/* Resend button */}
              <button
                type="button"
                disabled={isResending}
                onClick={() => handleResend()}
                className="w-full h-10 rounded-xl bg-[#f8f5f2] dark:bg-stone-900/90 hover:bg-[#efe8e0] dark:hover:bg-stone-800/90 border border-[#e8ded5] dark:border-stone-800 hover:border-amber-500/40 text-stone-800 dark:text-stone-200 text-xs font-semibold shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 mb-3"
              >
                {isResending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-600" />
                    <span>Resending Link...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" />
                    <span>Resend Verification Email</span>
                  </>
                )}
              </button>

              <Link
                href="/login"
                className="w-full h-10 rounded-xl bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] text-white font-semibold text-xs shadow-md border border-amber-500/30 flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.99]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Return to Sign In</span>
              </Link>
            </div>
          )}

          {/* ── State 4: Error or Expired Token ── */}
          {(status === "error" || status === "idle") && (
            <div className="py-2 flex flex-col items-center">
              <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mb-3">
                <AlertCircle className="h-8 w-8 text-rose-600 dark:text-rose-400" />
              </div>

              <h1 className="font-serif font-bold text-xl text-stone-900 dark:text-white tracking-tight mb-1.5">
                {status === "error" ? "Verification Link Expired or Invalid" : "Email Verification"}
              </h1>

              {errorMessage && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 dark:bg-rose-950/50 p-3 text-xs font-medium text-rose-700 dark:text-rose-300 w-full mb-4 text-center">
                  {errorMessage}
                </div>
              )}

              <p className="text-xs text-stone-600 dark:text-stone-400 font-sans max-w-xs mb-4">
                Enter your email address below to receive a fresh verification link.
              </p>

              {/* Resend Form */}
              <form onSubmit={handleResend} className="w-full space-y-3 mb-4">
                <div className="relative group text-left">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400 dark:text-stone-500 pointer-events-none" />
                  <input
                    type="email"
                    placeholder="name@company.com"
                    value={resendEmail}
                    onChange={(e) => {
                      setResendEmail(e.target.value);
                      if (resendError) setResendError("");
                    }}
                    className="w-full h-10.5 rounded-xl bg-[#f8f5f2] dark:bg-stone-900/90 border border-[#e8ded5] dark:border-stone-800 focus:border-amber-600 dark:focus:border-amber-500/70 focus:ring-amber-500/20 pl-10 pr-4 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 outline-none focus:ring-2 transition-all shadow-inner"
                  />
                </div>

                {resendError && (
                  <p className="text-rose-600 dark:text-rose-400 text-xs font-medium text-left ml-1">
                    {resendError}
                  </p>
                )}

                {resendSuccess && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 text-center">
                    {resendSuccess}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isResending}
                  className="w-full h-10.5 rounded-xl bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#b91c1c] hover:to-[#d97706] text-white font-semibold text-xs shadow-md border border-amber-500/30 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isResending ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Sending Link...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>Resend Verification Link</span>
                    </>
                  )}
                </button>
              </form>

              <Link
                href="/login"
                className="text-xs text-amber-800 dark:text-amber-400 hover:underline flex items-center gap-1 font-medium"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>Return to Sign In</span>
              </Link>
            </div>
          )}

          {/* Security badge at footer */}
          <div className="pt-4 mt-2 border-t border-[#f5e8d2] dark:border-stone-800/80 flex items-center justify-center gap-1.5 text-[10px] text-stone-500 dark:text-stone-400">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-700 dark:text-amber-500" />
            <span>Encrypted Token Verification • Plenary AI Security</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col items-center justify-center p-8">
          <Loader2 className="h-8 w-8 text-amber-500 animate-spin" />
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
