import React from "react";
import { useAuth } from "@/contexts/AuthContext";

export default function DashboardHeader() {
  const { user } = useAuth();

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = user?.full_name?.split(" ")[0] || "User";

  return (
    <div
      className="animate-fade-up"
      style={{
        marginBottom: "1.75rem",
      }}
    >
      <h1
        style={{
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          fontWeight: 800,
          fontSize: "1.75rem",
          color: "var(--text-primary)",
          margin: 0,
          letterSpacing: "-0.03em",
        }}
      >
        {greeting},{" "}
        <span
          style={{
            background: "linear-gradient(135deg, #A78BFA, #7C3AED)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
          }}
        >
          {firstName} 👋
        </span>
      </h1>
      <p
        style={{
          color: "var(--text-secondary)",
          fontSize: "0.9rem",
          margin: "0.3rem 0 0",
        }}
      >
        Here&apos;s what&apos;s happening with your meetings.
      </p>
    </div>
  );
}
