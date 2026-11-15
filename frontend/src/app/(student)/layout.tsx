import React from "react";
import { BottomNav } from "@/components/layout/BottomNav";

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen w-full max-w-3xl mx-auto bg-brand-surface-card border-x border-slate-200/90 shadow-soft flex flex-col relative">
      <main className="flex-1 w-full max-w-3xl mx-auto pb-24 md:pb-28">
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
