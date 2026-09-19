"use client";

import React, { useState, useEffect } from "react";
import Card from "@/components/ProfileCard";
import { BlurFade } from "@/components/ui/blur-fade";
import { useAuth } from "@/contexts/AuthContext";

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const [avatar, setAvatar] = useState<string | null>(null);

  useEffect(() => {
    if (user?.id) {
      const savedAvatar = localStorage.getItem(`plenary_avatar_${user.id}`);
      if (savedAvatar) setAvatar(savedAvatar);
    }
  }, [user]);

  const handleAvatarChange = (newAvatar: string) => {
    setAvatar(newAvatar);
    if (user?.id) {
      localStorage.setItem(`plenary_avatar_${user.id}`, newAvatar);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12 pt-4 flex flex-col items-center justify-center px-4 sm:px-6">
      <BlurFade delay={0.05} inView={false}>
        <div className="text-center mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold font-serif text-[var(--text-primary)]">
            Executive Profile
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
            Personal identity and workspace membership card
          </p>
        </div>
      </BlurFade>

      <BlurFade delay={0.1} inView={false}>
        <div className="flex justify-center w-full">
          <Card
            name="Admin User"
            role="Executive Administrator"
            company="Plenary Executive Systems"
            badge1="EXECUTIVE ADMIN"
            badge2="Active Workspace"
            avatarInitial="A"
            avatar={avatar}
            onAvatarChange={handleAvatarChange}
            email="admin@example.com"
            department="Executive Strategy"
            timezone="UTC+05:30 (India Standard Time)"
            memberSince="July 2026"
            onSignOut={logout}
          />
        </div>
      </BlurFade>
    </div>
  );
}
