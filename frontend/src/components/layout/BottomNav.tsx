"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Home, BookOpen, Radio, User } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

function BottomNavContent() {
  const pathname = usePathname();
  useSearchParams();
  const { t } = useLanguage();

  // Hide bottom nav during active examinations
  if (pathname.includes("/exam/") && !pathname.includes("/result")) {
    return null;
  }

  const isLiveActive = pathname.startsWith("/live-tests");
  const isMocksActive = pathname === "/exams";

  const navItems = [
    { key: "home", label: t("nav.home"), href: "/dashboard", icon: Home, isActive: pathname === "/dashboard" },
    { key: "mocks", label: t("nav.mocksShort"), href: "/exams", icon: BookOpen, isActive: isMocksActive },
    { key: "live", label: t("nav.liveTests"), href: "/live-tests", icon: Radio, isActive: isLiveActive, hasLiveBadge: true },
    { key: "profile", label: t("nav.profile"), href: "/profile", icon: User, isActive: pathname === "/profile" },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-brand-surface-card/95 backdrop-blur-md border-t border-slate-200 py-1.5 sm:py-2 shadow-soft safe-area-bottom">
      <div className="w-full max-w-3xl mx-auto flex items-center justify-around px-3 md:px-6">
        {navItems.map((item) => {
          const isActive = item.isActive;
          const Icon = item.icon;
          return (
            <Link
              key={item.key}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1 px-3 md:px-5 rounded-xl text-[11px] md:text-xs font-medium min-h-[48px] touch-target transition-all ${
                isActive
                  ? "text-brand-primary font-bold bg-brand-primary-light/60"
                  : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
              }`}
            >
              <div className="relative">
                <Icon
                  className={`w-5 h-5 mb-0.5 ${
                    isActive ? "text-brand-primary stroke-[2.2]" : "text-slate-500"
                  }`}
                />
                {item.hasLiveBadge && (
                  <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white animate-pulse" />
                )}
              </div>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export const BottomNav: React.FC = () => {
  return (
    <Suspense fallback={null}>
      <BottomNavContent />
    </Suspense>
  );
};
