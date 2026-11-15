import React from "react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen w-full max-w-3xl mx-auto bg-white border-x border-slate-200/90 shadow-sm flex flex-col relative">
      <main className="flex-1 w-full">{children}</main>
    </div>
  );
}
