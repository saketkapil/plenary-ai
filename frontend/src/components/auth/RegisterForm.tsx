"use client";

import { useState, useEffect, FormEvent, Suspense } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { getErrorMessage } from "@/lib/api";
import { authService } from "@/services/authService";
import { validateRegisterForm } from "@/utils/validation";
import SocialAuthButtons from "@/components/auth/SocialAuthButtons";
import {
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Lock,
  User,
  AlertCircle,
  Sparkles,
} from "lucide-react";

function RegisterFormInner() {
  const router = useRouter();
  const { register } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<"google" | "github" | null>(null);
  const [isColdStarting, setIsColdStarting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState("");

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isLoading || oauthLoading) {
      timer = setTimeout(() => {
        setIsColdStarting(true);
      }, 3500);
    } else {
      setIsColdStarting(false);
    }
    return () => clearTimeout(timer);
  }, [isLoading, oauthLoading]);

  // Google OAuth Signup
  const handleGoogleSignup = async () => {
    setGeneralError("");
    setOauthLoading("google");
    try {
      const { url, state } = await authService.getGoogleAuthUrl();
      sessionStorage.setItem("oauth_state", state);
      sessionStorage.setItem("oauth_provider", "google");
      window.location.href = url;
    } catch (err) {
      setGeneralError(getErrorMessage(err));
      setOauthLoading(null);
    }
  };

  // GitHub OAuth Signup
  const handleGithubSignup = async () => {
    setGeneralError("");
    setOauthLoading("github");
    try {
      const { url, state } = await authService.getGithubAuthUrl();
      sessionStorage.setItem("oauth_state", state);
      sessionStorage.setItem("oauth_provider", "github");
      window.location.href = url;
    } catch (err) {
      setGeneralError(getErrorMessage(err));
      setOauthLoading(null);
    }
  };

  // Submit email/password registration
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setGeneralError("");
    setErrors({});

    const validation = validateRegisterForm(fullName, email, password, confirmPassword);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setIsLoading(true);
    try {
      await register({ full_name: fullName.trim(), email: email.trim(), password });
      // Redirect to verification prompt page with the user's registered email
      router.replace(
        `/auth/verify-email?registered=true&email=${encodeURIComponent(email.trim())}`
      );
    } catch (err) {
      setGeneralError(getErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="animate-fade-up w-full max-w-[460px] flex flex-col justify-center">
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
                Create account
              </h1>
              <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5 font-sans">
                Start transcribing and analyzing your meetings with AI
              </p>
            </div>

            {/* Error Banner */}
            {generalError && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 dark:bg-rose-950/50 p-3.5 text-center text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center justify-center gap-2.5 shadow-sm animate-in fade-in slide-in-from-top-1 duration-200"
              >
                <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{generalError}</span>
              </div>
            )}

            {/* Social OAuth Buttons */}
            <SocialAuthButtons
              disabled={isLoading || !!oauthLoading}
              loadingProvider={oauthLoading}
              onGoogleClick={handleGoogleSignup}
              onGithubClick={handleGithubSignup}
              actionText="Continue"
            />

            {/* Sleek Executive Divider */}
            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#e8ded5] dark:border-stone-800" />
              </div>
              <div className="relative flex justify-center text-[11px] uppercase tracking-wider text-stone-500 dark:text-stone-400">
                <span className="bg-white/95 dark:bg-[#11141e]/95 px-3 font-medium">
                  Or register with email
                </span>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-3">
              {/* Full Name Field */}
              <div>
                <label
                  htmlFor="register-fullname"
                  className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1"
                >
                  Full Name
                </label>
                <div className="relative group">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400 dark:text-stone-500 group-focus-within:text-amber-700 dark:group-focus-within:text-amber-400 pointer-events-none transition-colors" />
                  <input
                    id="register-fullname"
                    type="text"
                    placeholder="e.g. Alex Morgan"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: "" }));
                      if (generalError) setGeneralError("");
                    }}
                    className={`w-full h-10 rounded-xl bg-[#f8f5f2] dark:bg-stone-900/90 border ${
                      errors.fullName
                        ? "border-rose-500/60 focus:border-rose-500 focus:ring-rose-500/20"
                        : "border-[#e8ded5] dark:border-stone-800 focus:border-amber-600 dark:focus:border-amber-500/70 focus:ring-amber-500/20"
                    } pl-10 pr-4 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 outline-none focus:bg-white dark:focus:bg-stone-900 focus:ring-2 transition-all shadow-inner`}
                  />
                </div>
                {errors.fullName && (
                  <p className="text-rose-600 dark:text-rose-400 text-xs mt-1 ml-1 font-medium">
                    {errors.fullName}
                  </p>
                )}
              </div>

              {/* Email Field */}
              <div>
                <label
                  htmlFor="register-email"
                  className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1"
                >
                  Work or Gmail Address
                </label>
                <div className="relative group">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400 dark:text-stone-500 group-focus-within:text-amber-700 dark:group-focus-within:text-amber-400 pointer-events-none transition-colors" />
                  <input
                    id="register-email"
                    type="email"
                    placeholder="name@company.com or name@gmail.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors((prev) => ({ ...prev, email: "" }));
                      if (generalError) setGeneralError("");
                    }}
                    className={`w-full h-10 rounded-xl bg-[#f8f5f2] dark:bg-stone-900/90 border ${
                      errors.email
                        ? "border-rose-500/60 focus:border-rose-500 focus:ring-rose-500/20"
                        : "border-[#e8ded5] dark:border-stone-800 focus:border-amber-600 dark:focus:border-amber-500/70 focus:ring-amber-500/20"
                    } pl-10 pr-4 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 outline-none focus:bg-white dark:focus:bg-stone-900 focus:ring-2 transition-all shadow-inner`}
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
                  htmlFor="register-password"
                  className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1"
                >
                  Password
                </label>
                <div className="relative group">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400 dark:text-stone-500 group-focus-within:text-amber-700 dark:group-focus-within:text-amber-400 pointer-events-none transition-colors" />
                  <input
                    id="register-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Minimum 8 characters"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors((prev) => ({ ...prev, password: "" }));
                      if (generalError) setGeneralError("");
                    }}
                    className={`w-full h-10 rounded-xl bg-[#f8f5f2] dark:bg-stone-900/90 border ${
                      errors.password
                        ? "border-rose-500/60 focus:border-rose-500 focus:ring-rose-500/20"
                        : "border-[#e8ded5] dark:border-stone-800 focus:border-amber-600 dark:focus:border-amber-500/70 focus:ring-amber-500/20"
                    } pl-10 pr-10 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 outline-none focus:bg-white dark:focus:bg-stone-900 focus:ring-2 transition-all shadow-inner`}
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

              {/* Confirm Password Field */}
              <div>
                <label
                  htmlFor="register-confirm-password"
                  className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1"
                >
                  Confirm Password
                </label>
                <div className="relative group">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400 dark:text-stone-500 group-focus-within:text-amber-700 dark:group-focus-within:text-amber-400 pointer-events-none transition-colors" />
                  <input
                    id="register-confirm-password"
                    type={showConfirm ? "text" : "password"}
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errors.confirmPassword)
                        setErrors((prev) => ({ ...prev, confirmPassword: "" }));
                      if (generalError) setGeneralError("");
                    }}
                    className={`w-full h-10 rounded-xl bg-[#f8f5f2] dark:bg-stone-900/90 border ${
                      errors.confirmPassword
                        ? "border-rose-500/60 focus:border-rose-500 focus:ring-rose-500/20"
                        : "border-[#e8ded5] dark:border-stone-800 focus:border-amber-600 dark:focus:border-amber-500/70 focus:ring-amber-500/20"
                    } pl-10 pr-10 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 outline-none focus:bg-white dark:focus:bg-stone-900 focus:ring-2 transition-all shadow-inner`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(!showConfirm)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 dark:text-stone-500 dark:hover:text-stone-300 p-1 cursor-pointer transition-colors"
                    aria-label="Toggle confirm password visibility"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.confirmPassword && (
                  <p className="text-rose-600 dark:text-rose-400 text-xs mt-1 ml-1 font-medium">
                    {errors.confirmPassword}
                  </p>
                )}
              </div>

              {/* Submit Button */}
              <button
                id="register-submit"
                type="submit"
                disabled={isLoading || !!oauthLoading}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] hover:from-[#b91c1c] hover:to-[#d97706] text-white font-semibold text-sm shadow-lg shadow-red-950/20 dark:shadow-red-950/40 hover:shadow-red-950/50 border border-amber-500/30 transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer active:scale-[0.99] mt-2"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-amber-200" />
                    <span>Creating Account...</span>
                  </>
                ) : (
                  <span>Create Account</span>
                )}
              </button>

              {/* Cold Start Indicator */}
              {isColdStarting && (
                <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400/90 font-mono bg-amber-500/10 border border-amber-500/20 rounded-lg py-1 px-2 animate-pulse text-center">
                  <Sparkles className="h-3 w-3 shrink-0 text-amber-500" />
                  <span>Waking up cloud backend (free-tier cold start)...</span>
                </div>
              )}
            </form>
          </div>

          {/* Footer Link */}
          <p className="text-center text-xs text-stone-600 dark:text-stone-400 mt-4">
            Already have an account?{" "}
            <Link
              href="/login"
              className="text-amber-700 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-300 font-semibold ml-1 transition-colors hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function RegisterForm() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col items-center justify-center p-8">
          <Loader2 className="h-8 w-8 text-amber-500 animate-spin" />
        </div>
      }
    >
      <RegisterFormInner />
    </Suspense>
  );
}
