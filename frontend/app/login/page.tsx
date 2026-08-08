"use client";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { getErrorMessage } from "@/lib/api/client";
import Input from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import ErrorAlert from "@/components/ui/ErrorAlert";
import PasswordToggle from "@/components/ui/PasswordToggle";
import { Brain } from "lucide-react";

export default function LoginPage() {
  const { login } = useAuth();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  function validateEmail(val: string): string | undefined {
    if (!val || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val))
      return "Enter a valid email address";
    return undefined;
  }

  function validatePassword(val: string): string | undefined {
    if (!val) return "Password is required";
    return undefined;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const emailErr = validateEmail(email);
    const passwordErr = validatePassword(password);
    if (emailErr || passwordErr) {
      setFieldErrors({ email: emailErr, password: passwordErr });
      return;
    }
    setError("");
    setLoading(true);
    try {
      await login({ email, password }, rememberMe);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12" style={{ background: "var(--bg-base)" }}>
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center gap-3 mb-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ background: "var(--primary)" }}>
            <Brain className="h-5 w-5 text-white" aria-hidden="true" />
          </div>
          <div className="text-center">
            <h1 className="text-xl font-semibold" style={{ color: "var(--text-primary)" }}>Welcome back</h1>
            <p className="text-sm mt-0.5" style={{ color: "var(--text-secondary)" }}>Sign in to Plenary AI</p>
          </div>
        </div>
        <div className="rounded-xl p-6" style={{ background: "var(--bg-card)", border: "1px solid var(--border-subtle)", boxShadow: "var(--shadow-md)" }}>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && <ErrorAlert message={error} onDismiss={() => setError("")} />}

            {/* Email field */}
            <Input
              label="Email address"
              type="email"
              id="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }}
              onBlur={() => setFieldErrors((prev) => ({ ...prev, email: validateEmail(email) }))}
              placeholder="you@example.com"
              autoComplete="email"
              autoFocus
              required
              disabled={loading}
              error={fieldErrors.email}
            />

            {/* Password field — inlined to allow correct PasswordToggle positioning inside the input box */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="password"
                className="text-sm font-medium"
                style={{ color: "var(--text-primary)" }}
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                  onBlur={(e) => {
                    // restore border style on blur
                    e.currentTarget.style.borderColor = fieldErrors.password
                      ? "var(--status-error)"
                      : "var(--border-strong)";
                    e.currentTarget.style.boxShadow = "var(--shadow-sm)";
                    setFieldErrors((prev) => ({ ...prev, password: validatePassword(password) }));
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = "var(--primary)";
                    e.currentTarget.style.boxShadow = "0 0 0 2px rgba(59,94,125,0.15)";
                  }}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                  disabled={loading}
                  aria-invalid={!!fieldErrors.password}
                  aria-describedby={fieldErrors.password ? "password-error" : undefined}
                  className="w-full rounded-md px-3 py-2 text-sm pr-10 transition-all duration-[var(--duration-fast)] placeholder:text-[var(--text-muted)] disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{
                    background: "white",
                    color: "var(--text-primary)",
                    border: fieldErrors.password
                      ? "1px solid var(--status-error)"
                      : "1px solid var(--border-strong)",
                    outline: "none",
                    boxShadow: "var(--shadow-sm)",
                  }}
                />
                <PasswordToggle
                  visible={showPassword}
                  onToggle={() => setShowPassword((v) => !v)}
                  disabled={loading}
                />
              </div>
              {fieldErrors.password && (
                <p
                  id="password-error"
                  className="text-xs"
                  style={{ color: "var(--status-error)" }}
                  role="alert"
                >
                  {fieldErrors.password}
                </p>
              )}
            </div>

            {/* Remember me + Forgot password */}
            <div className="flex items-center justify-between">
              <label
                className="flex items-center gap-2 text-sm cursor-pointer select-none"
                style={{ color: "var(--text-secondary)" }}
              >
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  disabled={loading}
                  className="h-4 w-4 rounded"
                  style={{ accentColor: "var(--primary)" }}
                />
                Remember me
              </label>
              <Link
                href="/forgot-password"
                className="text-sm font-medium"
                style={{ color: "var(--primary)" }}
              >
                Forgot password?
              </Link>
            </div>

            <Button type="submit" variant="primary" size="md" loading={loading} className="w-full mt-2">
              Sign in
            </Button>
          </form>
        </div>
        <p className="text-sm text-center mt-4" style={{ color: "var(--text-secondary)" }}>
          No account?{" "}
          <Link href="/register" className="font-medium" style={{ color: "var(--primary)" }}>
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
