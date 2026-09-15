"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { getErrorMessage } from "@/lib/api";
import { validateRegisterForm } from "@/utils/validation";
import { Eye, EyeOff, Loader2, Mail, Lock, User } from "lucide-react";

export default function RegisterForm() {
  const router = useRouter();
  const { register } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState("");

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
      router.replace("/login");
    } catch (err) {
      setGeneralError(getErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="animate-fade-up w-full max-w-[500px] flex flex-col justify-center">
      {/* Outer rounded square glow container */}
      <div className="w-full rounded-[32px] p-[1.5px] bg-gradient-to-b from-purple-500/40 via-purple-800/20 to-indigo-900/30 shadow-[0_0_60px_rgba(107,70,255,0.25)]">
        {/* Glass Card */}
        <div className="relative rounded-[30px] bg-[#120B29]/80 backdrop-blur-2xl border border-white/10 p-8 sm:p-10 flex flex-col justify-between overflow-hidden shadow-2xl">
          {/* Top Radial Glow */}
          <div className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 h-36 w-72 rounded-full bg-purple-600/30 blur-3xl" />

          <div>
            {/* Logo & Header */}
            <div className="text-center mb-6">
              <div className="flex justify-center mb-3">
                <div className="w-14 h-14 rounded-2xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center p-2.5 shadow-lg shadow-purple-500/20">
                  <Image
                    src="/Logo.png"
                    alt="Plenary"
                    width={40}
                    height={40}
                    className="object-contain"
                  />
                </div>
              </div>
              <h1 className="font-extrabold text-2xl sm:text-3xl text-white tracking-tight">
                Create account
              </h1>
              <p className="text-sm text-slate-300 mt-1">
                Start transcribing and analyzing your meetings with AI
              </p>
            </div>

            {/* General Error Banner */}
            {generalError && (
              <div className="mb-5 rounded-xl border border-rose-500/30 bg-rose-500/15 p-3.5 text-center text-xs font-semibold text-rose-200">
                {generalError}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Full Name Field */}
              <div>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                  <input
                    id="register-fullname"
                    type="text"
                    placeholder="Full name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: "" }));
                    }}
                    className={`w-full h-11 rounded-xl bg-slate-950/60 border ${
                      errors.fullName ? "border-rose-500/60" : "border-purple-500/25 focus:border-purple-500"
                    } pl-11 pr-4 text-sm text-white placeholder:text-slate-400 outline-none backdrop-blur-md transition-all`}
                  />
                </div>
                {errors.fullName && (
                  <p className="text-rose-300 text-xs mt-1 ml-2">{errors.fullName}</p>
                )}
              </div>

              {/* Email Field */}
              <div>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                  <input
                    id="register-email"
                    type="email"
                    placeholder="Email address"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors((prev) => ({ ...prev, email: "" }));
                    }}
                    className={`w-full h-11 rounded-xl bg-slate-950/60 border ${
                      errors.email ? "border-rose-500/60" : "border-purple-500/25 focus:border-purple-500"
                    } pl-11 pr-4 text-sm text-white placeholder:text-slate-400 outline-none backdrop-blur-md transition-all`}
                  />
                </div>
                {errors.email && (
                  <p className="text-rose-300 text-xs mt-1 ml-2">{errors.email}</p>
                )}
              </div>

              {/* Password Field */}
              <div>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                  <input
                    id="register-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Password (min. 8 characters)"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors((prev) => ({ ...prev, password: "" }));
                    }}
                    className={`w-full h-11 rounded-xl bg-slate-950/60 border ${
                      errors.password ? "border-rose-500/60" : "border-purple-500/25 focus:border-purple-500"
                    } pl-11 pr-11 text-sm text-white placeholder:text-slate-400 outline-none backdrop-blur-md transition-all`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-rose-300 text-xs mt-1 ml-2">{errors.password}</p>
                )}
              </div>

              {/* Confirm Password Field */}
              <div>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                  <input
                    id="register-confirm-password"
                    type={showConfirm ? "text" : "password"}
                    placeholder="Confirm password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errors.confirmPassword)
                        setErrors((prev) => ({ ...prev, confirmPassword: "" }));
                    }}
                    className={`w-full h-11 rounded-xl bg-slate-950/60 border ${
                      errors.confirmPassword
                        ? "border-rose-500/60"
                        : "border-purple-500/25 focus:border-purple-500"
                    } pl-11 pr-11 text-sm text-white placeholder:text-slate-400 outline-none backdrop-blur-md transition-all`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(!showConfirm)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
                    aria-label="Toggle confirm password visibility"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.confirmPassword && (
                  <p className="text-rose-300 text-xs mt-1 ml-2">{errors.confirmPassword}</p>
                )}
              </div>

              {/* Register Button */}
              <button
                id="register-submit"
                type="submit"
                disabled={isLoading}
                className="w-full h-12 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-purple-600/30 hover:shadow-purple-600/50 transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer mt-3"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Creating Account...</span>
                  </>
                ) : (
                  <span>Create Account</span>
                )}
              </button>
            </form>
          </div>

          {/* Footer Link */}
          <p className="text-center text-xs text-slate-300 mt-6">
            Already have an account?{" "}
            <Link
              href="/login"
              className="text-purple-300 hover:text-purple-200 font-bold ml-1 transition-colors"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
