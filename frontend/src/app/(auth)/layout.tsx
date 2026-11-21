"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Languages } from "lucide-react";
import { useExamStore } from "@/stores/exam-store";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const language = useExamStore((state) => state.language);
  const setLanguage = useExamStore((state) => state.setLanguage);

  return (
    <div className="min-h-[calc(100vh-80px)] flex flex-col justify-center py-8 px-4 bg-brand-surface-base">
      {/* Aligned Top Navigation Bar */}
      <div className="max-w-md w-full mx-auto mb-4 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors touch-target group"
        >
          <span>{language === "bn" ? "← হোমে ফিরে যান" : "← Back to Home"}</span>
        </Link>

        <button
          type="button"
          onClick={() => setLanguage(language === "bn" ? "en" : "bn")}
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200/90 shadow-sm px-3.5 py-1.5 rounded-full hover:bg-slate-50 hover:text-brand-primary hover:border-brand-primary/30 transition-all touch-target cursor-pointer"
        >
          <Languages className="w-3.5 h-3.5 text-brand-primary" />
          <span>{language === "en" ? "বাংলায় পরিবর্তন করুন" : "Switch to English"}</span>
        </button>
      </div>

      <main className="w-full">{children}</main>
    </div>
  );
}
