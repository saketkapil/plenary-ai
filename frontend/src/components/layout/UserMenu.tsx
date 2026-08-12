import React, { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { User, Settings, LogOut, ChevronDown } from "lucide-react";

export default function UserMenu() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const initial = user?.full_name?.charAt(0)?.toUpperCase() || "U";

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div ref={dropdownRef} style={{ position: "relative" }}>
      <button
        id="user-profile-menu-button"
        onClick={() => setIsOpen(!isOpen)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.5rem",
          padding: "0.35rem 0.65rem 0.35rem 0.4rem",
          background: "rgba(255, 255, 255, 0.05)",
          border: "1px solid rgba(107, 70, 255, 0.2)",
          borderRadius: "999px",
          cursor: "pointer",
          transition: "all 150ms ease",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = "rgba(107, 70, 255, 0.12)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = "rgba(255, 255, 255, 0.05)";
        }}
      >
        <div
          style={{
            width: "28px",
            height: "28px",
            borderRadius: "50%",
            background: "linear-gradient(135deg, #6B46FF, #9333EA)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "white",
            fontWeight: 700,
            fontSize: "0.78rem",
          }}
        >
          {initial}
        </div>
        <span
          style={{
            fontSize: "0.82rem",
            fontWeight: 600,
            color: "var(--text-primary)",
            maxWidth: "100px",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {user?.full_name?.split(" ")[0] || "User"}
        </span>
        <ChevronDown size={14} color="var(--text-muted)" />
      </button>

      {isOpen && (
        <div
          className="animate-fade-up"
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 0.5rem)",
            width: "200px",
            background: "rgba(20, 14, 40, 0.98)",
            border: "1px solid rgba(107, 70, 255, 0.2)",
            borderRadius: "14px",
            padding: "0.5rem",
            boxShadow: "0 10px 40px rgba(0,0,0,0.5), 0 0 30px rgba(107,70,255,0.15)",
            backdropFilter: "blur(20px)",
            zIndex: 100,
          }}
        >
          <div
            style={{
              padding: "0.5rem 0.75rem",
              borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
              marginBottom: "0.35rem",
            }}
          >
            <p
              style={{
                fontSize: "0.82rem",
                fontWeight: 600,
                color: "var(--text-primary)",
                margin: 0,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {user?.full_name || "User"}
            </p>
            <p
              style={{
                fontSize: "0.72rem",
                color: "var(--text-muted)",
                margin: "0.1rem 0 0",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {user?.email}
            </p>
          </div>

          <button
            onClick={() => {
              setIsOpen(false);
              router.push("/settings");
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.6rem",
              width: "100%",
              padding: "0.5rem 0.75rem",
              background: "none",
              border: "none",
              borderRadius: "8px",
              color: "var(--text-secondary)",
              fontSize: "0.82rem",
              fontWeight: 500,
              cursor: "pointer",
              textAlign: "left",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(107, 70, 255, 0.1)";
              e.currentTarget.style.color = "var(--text-primary)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "none";
              e.currentTarget.style.color = "var(--text-secondary)";
            }}
          >
            <Settings size={15} />
            <span>Settings</span>
          </button>

          <button
            onClick={() => {
              setIsOpen(false);
              logout();
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.6rem",
              width: "100%",
              padding: "0.5rem 0.75rem",
              background: "none",
              border: "none",
              borderRadius: "8px",
              color: "#F87171",
              fontSize: "0.82rem",
              fontWeight: 500,
              cursor: "pointer",
              textAlign: "left",
              marginTop: "0.2rem",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(248, 113, 113, 0.1)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "none";
            }}
          >
            <LogOut size={15} />
            <span>Logout</span>
          </button>
        </div>
      )}
    </div>
  );
}
