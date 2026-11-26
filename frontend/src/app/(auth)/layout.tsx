"use client";

import React from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { LanguageToggle } from "@/components/ui/LanguageToggle";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { t } = useLanguage();

  return (
    <div className="min-h-[calc(100vh-80px)] flex flex-col justify-center py-8 px-4 bg-brand-surface-base">
      {/* Aligned Top Navigation Bar */}
      <div className="max-w-md w-full mx-auto mb-4 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors touch-target group"
        >
          <span>{t("auth.backHome")}</span>
        </Link>

        <LanguageToggle />
      </div>

      <main className="w-full">{children}</main>
    </div>
  );
}
