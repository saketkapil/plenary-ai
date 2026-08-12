"use client";

import { ReactNode, useState } from "react";
import { AuthProvider } from "@/contexts/AuthContext";

// Pre-defined transparent bubble positions & properties
const BUBBLES = [
  { id: 1, x: 12, y: 18, size: 11, speed: 9, delay: 0, divFactor: 35 },
  { id: 2, x: 82, y: 15, size: 10, speed: 11, delay: 1, divFactor: -40 },
  { id: 3, x: 22, y: 75, size: 11, speed: 8, delay: 2, divFactor: 45 },
  { id: 4, x: 88, y: 80, size: 9, speed: 12, delay: 0.5, divFactor: -30 },
  { id: 5, x: 48, y: 12, size: 5, speed: 7, delay: 3, divFactor: 25 },
  { id: 6, x: 72, y: 48, size: 9, speed: 10, delay: 1.5, divFactor: -35 },
  { id: 7, x: 15, y: 45, size: 9, speed: 9.5, delay: 2.5, divFactor: 40 },
  { id: 8, x: 92, y: 35, size: 8, speed: 8.5, delay: 4, divFactor: -25 },
  { id: 9, x: 35, y: 88, size: 6, speed: 10.5, delay: 1.8, divFactor: 30 },
  { id: 10, x: 62, y: 82, size: 19, speed: 7.5, delay: 3.2, divFactor: -38 },
  { id: 11, x: 5, y: 82, size: 10, speed: 11.5, delay: 0.8, divFactor: 48 },
  { id: 12, x: 55, y: 55, size: 9, speed: 6.5, delay: 2.2, divFactor: 20 },
  { id: 13, x: 78, y: 22, size: 9, speed: 9.2, delay: 3.8, divFactor: -42 },
  { id: 14, x: 28, y: 32, size: 8, speed: 8.8, delay: 1.2, divFactor: 32 },
  { id: 15, x: 42, y: 68, size: 10, speed: 10, delay: 2.8, divFactor: -28 },
  { id: 16, x: 85, y: 65, size: 10, speed: 7.8, delay: 0.3, divFactor: -36 },
];

export default function AuthLayout({ children }: { children: ReactNode }) {
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const { clientX, clientY } = e;
    const { innerWidth, innerHeight } = window;
    // Normalized offset from screen center (-1 to +1)
    const offsetX = (clientX - innerWidth / 2) / (innerWidth / 2);
    const offsetY = (clientY - innerHeight / 2) / (innerHeight / 2);
    setMousePos({ x: offsetX, y: offsetY });
  };

  return (
    <AuthProvider>
      <div
        onMouseMove={handleMouseMove}
        style={{
          minHeight: "100vh",
          width: "100%",
          // Dark background close to dashboard dark (#0A0715) but rich deep slate-purple, NOT pure black
          background: `radial-gradient(ellipse at 50% 20%, #120B29 0%, #0A0718 60%, #070512 100%)`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          overflow: "hidden",
          padding: "2rem 1rem",
        }}
      >
        {/* ── Ambient Subtle Grid Overlay ────────────────────────────────────── */}
        <div
          style={{
            position: "absolute",
            inset: "-20px",
            backgroundImage: `
              linear-gradient(rgba(107, 70, 255, 0.035) 1px, transparent 1px),
              linear-gradient(90deg, rgba(107, 70, 255, 0.035) 1px, transparent 1px)
            `,
            backgroundSize: "60px 60px",
            pointerEvents: "none",
          }}
        />

        {/* ── Transparent Glass Bubbles with Continuous Motion & Cursor Divergence ─ */}
        {BUBBLES.map((b) => {
          // Calculate divergence push vector away from mouse position
          const normX = (b.x - 50) / 50;
          const normY = (b.y - 50) / 50;
          const divX = (normX - mousePos.x) * (b.divFactor * 0.8);
          const divY = (normY - mousePos.y) * (b.divFactor * 0.8);

          return (
            <div
              key={b.id}
              style={{
                position: "absolute",
                left: `${b.x}%`,
                top: `${b.y}%`,
                width: `${b.size}px`,
                height: `${b.size}px`,
                borderRadius: "50%",
                // Transparent glass sphere styling
                background: "radial-gradient(circle at 35% 35%, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.02) 60%, rgba(107, 70, 255, 0.05) 100%)",
                border: "1px solid rgba(255, 255, 255, 0.12)",
                boxShadow: "inset 0 2px 6px rgba(255, 255, 255, 0.15), inset 0 -3px 8px rgba(107, 70, 255, 0.1), 0 4px 20px rgba(0, 0, 0, 0.2)",
                backdropFilter: "blur(4px)",
                WebkitBackdropFilter: "blur(4px)",
                pointerEvents: "none",
                // Moderate speed continuous floating + dynamic divergence offset
                animation: `transparent-bubble-float ${b.speed}s ease-in-out ${b.delay}s infinite alternate`,
                transform: `translate(${divX}px, ${divY}px)`,
                transition: "transform 0.4s ease-out",
              }}
            />
          );
        })}

        {/* ── Page Content Container ───────────────────────────────────────────── */}
        <div style={{ position: "relative", zIndex: 10, width: "100%", display: "flex", justifyContent: "center" }}>
          {children}
        </div>

        {/* Keyframe animation for continuous moderate speed floating */}
        <style>{`
          @keyframes transparent-bubble-float {
            0% {
              transform: translateY(0px) translateX(0px) scale(1);
            }
            50% {
              transform: translateY(-28px) translateX(18px) scale(1.05);
            }
            100% {
              transform: translateY(-50px) translateX(-15px) scale(0.96);
            }
          }
        `}</style>
      </div>
    </AuthProvider>
  );
}
