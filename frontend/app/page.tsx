"use client";

import { Brain } from "lucide-react";
import Link from "next/link";

export default function Home() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="text-center max-w-md px-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600 mx-auto mb-6">
          <Brain className="h-8 w-8 text-white" />
        </div>
        <h1 className="text-3xl font-bold text-slate-900 mb-2">
          Plenary AI
        </h1>
        <p className="text-slate-600 mb-8">
          AI-Powered Meeting Intelligence Dashboard
        </p>
        <Link
          href="/login"
          className="inline-block w-full bg-indigo-600 text-white font-medium py-3 rounded-lg hover:bg-indigo-700 transition-colors"
        >
          Get Started
        </Link>
      </div>
    </div>
  );
}
