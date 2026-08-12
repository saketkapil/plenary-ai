"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search, Bell, Sun, Moon } from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";
import UserMenu from "./UserMenu";

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "",
  "/meetings": "Meetings",
  "/search": "Search",
  "/settings": "Settings",
  "/admin": "Admin Dashboard",
};

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [searchQuery, setSearchQuery] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);

  const pageTitle =
    PAGE_TITLES[pathname] !== undefined
      ? PAGE_TITLES[pathname]
      : pathname.startsWith("/meetings/")
      ? "Meeting Detail"
      : "Planery";

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    setSearchQuery("");
  };

  return (
    <header
      style={{
        height: "60px",
        background: "var(--bg-header)",
        borderBottom: "1px solid var(--border-color)",
        backdropFilter: "blur(20px)",
        display: "flex",
        alignItems: "center",
        padding: "0 1.5rem",
        gap: "1rem",
        position: "sticky",
        top: 0,
        zIndex: 40,
        transition: "background 250ms ease, border-color 250ms ease",
      }}
    >
      {/* Page Title */}
      {pageTitle && (
        <h2
          style={{
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            fontWeight: 700,
            fontSize: "1.05rem",
            color: "var(--text-primary)",
            margin: 0,
            flex: "0 0 auto",
          }}
        >
          {pageTitle}
        </h2>
      )}

      {/* Search Bar */}
      <form
        onSubmit={handleSearch}
        style={{
          flex: 1,
          maxWidth: "420px",
          marginLeft: "auto",
          position: "relative",
        }}
      >
        <Search
          size={15}
          style={{
            position: "absolute",
            left: "0.9rem",
            top: "50%",
            transform: "translateY(-50%)",
            color: "var(--text-muted)",
            pointerEvents: "none",
          }}
        />
        <input
          id="header-search-input"
          type="text"
          placeholder="🔍 Search meetings…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            width: "100%",
            background: "var(--bg-input)",
            border: "1px solid var(--border-color)",
            borderRadius: "999px",
            padding: "0.45rem 1rem 0.45rem 2.4rem",
            color: "var(--text-primary)",
            fontSize: "0.85rem",
            outline: "none",
            transition: "all 200ms ease",
          }}
          onFocus={(e) => {
            e.target.style.borderColor = "rgba(107,70,255,0.5)";
            e.target.style.background = "rgba(107,70,255,0.07)";
          }}
          onBlur={(e) => {
            e.target.style.borderColor = "var(--border-color)";
            e.target.style.background = "var(--bg-input)";
          }}
        />
      </form>

      {/* Theme Toggle Button (Light/Dark mode) */}
      <button
        id="theme-toggle-button"
        onClick={toggleTheme}
        title={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"}
        style={{
          width: "36px",
          height: "36px",
          borderRadius: "50%",
          background: "var(--bg-input)",
          border: "1px solid var(--border-color)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: theme === "dark" ? "#FBBF24" : "#6B46FF",
          cursor: "pointer",
          transition: "all 200ms ease",
          boxShadow: theme === "dark" ? "0 0 12px rgba(251, 191, 36, 0.2)" : "0 0 12px rgba(107, 70, 255, 0.2)",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = "scale(1.08)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = "scale(1)";
        }}
      >
        {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
      </button>

      {/* Notifications Icon & Dropdown */}
      <div style={{ position: "relative" }}>
        <button
          onClick={() => setShowNotifications(!showNotifications)}
          style={{
            width: "36px",
            height: "36px",
            borderRadius: "50%",
            background: "var(--bg-input)",
            border: "1px solid var(--border-color)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--text-secondary)",
            cursor: "pointer",
            position: "relative",
            transition: "all 150ms ease",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = "rgba(107,70,255,0.12)";
            e.currentTarget.style.color = "var(--text-primary)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "var(--bg-input)";
            e.currentTarget.style.color = "var(--text-secondary)";
          }}
        >
          <Bell size={16} />
        </button>

        {showNotifications && (
          <div
            className="animate-fade-up"
            style={{
              position: "absolute",
              right: 0,
              top: "calc(100% + 0.5rem)",
              width: "280px",
              background: "var(--bg-modal)",
              border: "1px solid var(--border-color)",
              borderRadius: "14px",
              padding: "1rem",
              boxShadow: "0 10px 40px rgba(0,0,0,0.3)",
              backdropFilter: "blur(20px)",
              zIndex: 100,
            }}
          >
            <p style={{ fontWeight: 700, fontSize: "0.85rem", color: "var(--text-primary)", margin: "0 0 0.5rem" }}>
              Notifications
            </p>
            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", padding: "0.5rem 0" }}>
              No new notifications. Real-time status updates appear directly in your dashboard.
            </div>
          </div>
        )}
      </div>

      {/* User Profile Menu */}
      <UserMenu />
    </header>
  );
}
