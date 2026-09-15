"use client";

import { ReactNode, useEffect } from "react";
import { useRouter } from "next/navigation";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import Sidebar from "@/components/layout/Sidebar";
import Header from "@/components/layout/Header";
import VoiceAssistantWidget from "@/components/assistant/VoiceAssistantWidget";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      retry: 1,
    },
  },
});

function AppShell({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-app)]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 text-amber-500 animate-spin" />
          <p className="text-xs text-[var(--text-muted)]">Loading Plenary AI...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) return null;

  return (
    <div className="flex min-h-screen text-[var(--text-primary)] relative overflow-x-hidden">
      {/* Ambient glassmorphic light glow effects — Elegant Luxury Wine & Amber Aura */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-[15%] -left-[10%] h-[600px] w-[600px] rounded-full bg-amber-600/[0.08] dark:bg-amber-800/[0.06] blur-[140px] animate-float-orb-slow" />
        <div className="absolute top-[20%] -right-[8%] h-[640px] w-[640px] rounded-full bg-red-800/[0.07] dark:bg-red-950/[0.12] blur-[150px] animate-float-orb-alt" />
        <div className="absolute -bottom-[10%] left-[20%] h-[580px] w-[580px] rounded-full bg-[#9b2c2c]/[0.06] dark:bg-[#7f1d1d]/[0.08] blur-[130px] animate-float-orb" />
        <div className="absolute top-[50%] left-[3%] h-[440px] w-[440px] rounded-full bg-amber-500/[0.06] dark:bg-amber-950/[0.07] blur-[120px]" />
      </div>

      {/* Sidebar (handles desktop fixed + mobile slide-out drawer) */}
      <Sidebar />

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 flex flex-col min-h-screen min-w-0 md:ml-[240px] transition-[margin] duration-200">
        <Header />
        <main className="flex-1 min-w-0 px-4 py-3 sm:px-6 sm:py-4 lg:px-8 lg:py-4 overflow-y-auto max-w-full">
          {children}
        </main>
      </div>

      {/* Global Voice & In-Context Assistant */}
      <VoiceAssistantWidget />
    </div>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClient}>
        <AppShell>{children}</AppShell>
      </QueryClientProvider>
    </AuthProvider>
  );
}
