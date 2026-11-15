import React from "react";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen w-full bg-slate-100/90 text-slate-900">
      <main className="w-full">{children}</main>
    </div>
  );
}
