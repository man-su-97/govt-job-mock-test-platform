import type { Metadata, Viewport } from "next";
import "./globals.css";
import "katex/dist/katex.min.css";

export const metadata: Metadata = {
  title: "West Bengal Mock Test Platform",
  description: "Mobile-first examination platform for WBCS, WB Police, and WBPSC aspirants.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full bg-slate-100/90 text-slate-900 antialiased selection:bg-emerald-500 selection:text-white font-sans">
        {children}
      </body>
    </html>
  );
}
