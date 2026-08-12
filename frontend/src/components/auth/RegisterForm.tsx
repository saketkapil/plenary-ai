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
    <div
      className="animate-fade-up"
      style={{
        width: "100%",
        maxWidth: "520px",
        minHeight: "560px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
      }}
    >
      {/* Outer rounded square glow container */}
      <div
        style={{
          background: "rgba(25, 6, 68, 0.75)",
          borderRadius: "34px",
          padding: "2px",
          border: "1px solid rgba(147, 100, 255, 0.28)",
          boxShadow: "0 0 80px rgba(107, 70, 255, 0.2), 0 0 160px rgba(107, 70, 255, 0.08)",
          width: "100%",
        }}
      >
        {/* Glass Card - Rounded Square Shape */}
        <div
          style={{
            background: "rgba(32, 22, 60, 0.55)",
            backdropFilter: "blur(30px)",
            WebkitBackdropFilter: "blur(30px)",
            border: "1px solid rgba(255, 255, 255, 0.12)",
            borderRadius: "32px",
            padding: "2.5rem 2.5rem 2.25rem",
            position: "relative",
            overflow: "hidden",
            minHeight: "556px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          {/* Top Radial Glow */}
          <div
            style={{
              position: "absolute",
              top: "-70px",
              left: "50%",
              transform: "translateX(-50%)",
              width: "280px",
              height: "140px",
              background: "radial-gradient(ellipse, rgba(147,51,234,0.28) 0%, transparent 70%)",
              pointerEvents: "none",
            }}
          />

          <div>
            {/* Logo & Header */}
            <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
              <div style={{ display: "flex", justifyContent: "center", marginBottom: "1rem" }}>
                <div
                  style={{
                    width: "76px",
                    height: "76px",
                    borderRadius: "20px",
                    background: "rgba(107,70,255,0.14)",
                    border: "1px solid rgba(107,70,255,0.3)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "8px",
                    boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
                  }}
                >
                  <Image
                    src="/Logo.png"
                    alt="Planery"
                    width={56}
                    height={56}
                    style={{ objectFit: "contain" }}
                  />
                </div>
              </div>
              <h1
                style={{
                  fontFamily: "'Plus Jakarta Sans', sans-serif",
                  fontWeight: 800,
                  fontSize: "1.7rem",
                  color: "var(--text-primary, #FFFFFF)",
                  margin: 0,
                  letterSpacing: "-0.02em",
                }}
              >
                Create account
              </h1>
              <p
                style={{
                  color: "var(--text-secondary, #94A3B8)",
                  fontSize: "0.88rem",
                  marginTop: "0.25rem",
                }}
              >
                Join Planery and transform your meetings
              </p>
            </div>

            {/* General Error Banner */}
            {generalError && (
              <div
                style={{
                  background: "rgba(248, 113, 113, 0.12)",
                  border: "1px solid rgba(248, 113, 113, 0.3)",
                  borderRadius: "14px",
                  padding: "0.75rem 1rem",
                  color: "#FCA5A5",
                  fontSize: "0.85rem",
                  marginBottom: "1rem",
                  textAlign: "center",
                }}
              >
                {generalError}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              {/* Full Name */}
              <div>
                <div style={{ position: "relative" }}>
                  <User
                    size={17}
                    style={{
                      position: "absolute",
                      left: "1.2rem",
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--text-muted, #64748B)",
                      pointerEvents: "none",
                    }}
                  />
                  <input
                    id="register-name"
                    type="text"
                    placeholder="Full name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: "" }));
                    }}
                    className="input-glass"
                    style={{
                      paddingLeft: "3rem",
                      borderRadius: "14px",
                      borderColor: errors.fullName ? "rgba(248, 113, 113, 0.5)" : undefined,
                    }}
                  />
                </div>
                {errors.fullName && (
                  <p style={{ color: "#FCA5A5", fontSize: "0.75rem", marginTop: "0.25rem", marginLeft: "0.5rem" }}>
                    {errors.fullName}
                  </p>
                )}
              </div>

              {/* Email */}
              <div>
                <div style={{ position: "relative" }}>
                  <Mail
                    size={17}
                    style={{
                      position: "absolute",
                      left: "1.2rem",
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--text-muted, #64748B)",
                      pointerEvents: "none",
                    }}
                  />
                  <input
                    id="register-email"
                    type="email"
                    placeholder="Email address"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors((prev) => ({ ...prev, email: "" }));
                    }}
                    className="input-glass"
                    style={{
                      paddingLeft: "3rem",
                      borderRadius: "14px",
                      borderColor: errors.email ? "rgba(248, 113, 113, 0.5)" : undefined,
                    }}
                  />
                </div>
                {errors.email && (
                  <p style={{ color: "#FCA5A5", fontSize: "0.75rem", marginTop: "0.25rem", marginLeft: "0.5rem" }}>
                    {errors.email}
                  </p>
                )}
              </div>

              {/* Password */}
              <div>
                <div style={{ position: "relative" }}>
                  <Lock
                    size={17}
                    style={{
                      position: "absolute",
                      left: "1.2rem",
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--text-muted, #64748B)",
                      pointerEvents: "none",
                    }}
                  />
                  <input
                    id="register-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Password (min. 8 characters)"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors((prev) => ({ ...prev, password: "" }));
                    }}
                    className="input-glass"
                    style={{
                      paddingLeft: "3rem",
                      paddingRight: "3.25rem",
                      borderRadius: "14px",
                      borderColor: errors.password ? "rgba(248, 113, 113, 0.5)" : undefined,
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{
                      position: "absolute",
                      right: "1.1rem",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      color: "var(--text-muted, #64748B)",
                      padding: 0,
                      display: "flex",
                    }}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                {errors.password && (
                  <p style={{ color: "#FCA5A5", fontSize: "0.75rem", marginTop: "0.25rem", marginLeft: "0.5rem" }}>
                    {errors.password}
                  </p>
                )}
              </div>

              {/* Confirm Password */}
              <div>
                <div style={{ position: "relative" }}>
                  <Lock
                    size={17}
                    style={{
                      position: "absolute",
                      left: "1.2rem",
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--text-muted, #64748B)",
                      pointerEvents: "none",
                    }}
                  />
                  <input
                    id="register-confirm-password"
                    type={showConfirm ? "text" : "password"}
                    placeholder="Confirm password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errors.confirmPassword) setErrors((prev) => ({ ...prev, confirmPassword: "" }));
                    }}
                    className="input-glass"
                    style={{
                      paddingLeft: "3rem",
                      paddingRight: "3.25rem",
                      borderRadius: "14px",
                      borderColor: errors.confirmPassword ? "rgba(248, 113, 113, 0.5)" : undefined,
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(!showConfirm)}
                    style={{
                      position: "absolute",
                      right: "1.1rem",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      color: "var(--text-muted, #64748B)",
                      padding: 0,
                      display: "flex",
                    }}
                  >
                    {showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                {errors.confirmPassword && (
                  <p style={{ color: "#FCA5A5", fontSize: "0.75rem", marginTop: "0.25rem", marginLeft: "0.5rem" }}>
                    {errors.confirmPassword}
                  </p>
                )}
              </div>

              {/* Submit Button */}
              <button
                id="register-submit"
                type="submit"
                disabled={isLoading}
                className="btn-primary"
                style={{ marginTop: "0.5rem", borderRadius: "16px", minHeight: "52px" }}
              >
                {isLoading ? (
                  <span style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
                    <Loader2 size={17} style={{ animation: "spin 1s linear infinite" }} />
                    Creating account…
                  </span>
                ) : (
                  "Create Account"
                )}
              </button>
            </form>
          </div>

          {/* Footer Link */}
          <p
            style={{
              textAlign: "center",
              marginTop: "1.25rem",
              color: "var(--text-secondary, #94A3B8)",
              fontSize: "0.9rem",
            }}
          >
            Already have an account?{" "}
            <Link
              href="/login"
              style={{
                color: "var(--color-brand-light, #A78BFA)",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
