import React from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { Navbar } from "@/components/Navbar";

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Navbar />
      <div className="min-h-screen w-full max-w-3xl lg:max-w-6xl mx-auto bg-brand-surface-card border-x border-slate-200/90 shadow-soft flex flex-col relative pb-28 md:pb-10">
        <main className="flex-1 w-full">
          {children}
        </main>
        <BottomNav />
      </div>
    </>
  );
}
