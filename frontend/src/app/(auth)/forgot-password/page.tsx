"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, KeyRound } from "lucide-react";

export default function ForgotPasswordPage() {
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
          background: "rgba(75, 45, 140, 0.25)",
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
            padding: "3rem 2.5rem 2.5rem",
            position: "relative",
            overflow: "hidden",
            minHeight: "556px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            textAlign: "center",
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
              background: "radial-gradient(ellipse, rgba(107,70,255,0.28) 0%, transparent 70%)",
              pointerEvents: "none",
            }}
          />

          <div>
            {/* Logo */}
            <div style={{ display: "flex", justifyContent: "center", marginBottom: "1.5rem" }}>
              <div
                style={{
                  width: "84px",
                  height: "84px",
                  borderRadius: "22px",
                  background: "rgba(107,70,255,0.14)",
                  border: "1px solid rgba(107,70,255,0.3)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "10px",
                  boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
                }}
              >
                <Image
                  src="/Logo.png"
                  alt="Planery"
                  width={64}
                  height={64}
                  style={{ objectFit: "contain" }}
                />
              </div>
            </div>

            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.5rem",
                background: "rgba(107, 70, 255, 0.15)",
                border: "1px solid rgba(107, 70, 255, 0.3)",
                borderRadius: "20px",
                padding: "0.4rem 1.1rem",
                color: "#A78BFA",
                fontSize: "0.85rem",
                fontWeight: 600,
                marginBottom: "1.25rem",
              }}
            >
              <KeyRound size={16} />
              <span>Reset Password</span>
            </div>

            <h1
              style={{
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                fontWeight: 800,
                fontSize: "1.7rem",
                color: "var(--text-primary, #FFFFFF)",
                margin: "0 0 0.6rem",
                letterSpacing: "-0.02em",
              }}
            >
              Coming Soon
            </h1>

            <p
              style={{
                color: "var(--text-secondary, #94A3B8)",
                fontSize: "0.92rem",
                lineHeight: "1.6",
                maxWidth: "380px",
                margin: "0 auto 2rem",
              }}
            >
              Self-service password reset is currently under development. Please contact your workspace administrator or try signing in again.
            </p>
          </div>

          <Link
            href="/login"
            className="btn-primary"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.5rem",
              textDecoration: "none",
              width: "100%",
              borderRadius: "16px",
              minHeight: "52px",
            }}
          >
            <ArrowLeft size={17} />
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
