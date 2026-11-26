import type { Metadata, Viewport } from "next";
import "./globals.css";
import "katex/dist/katex.min.css";
import { Footer } from "@/components/Footer";
import { ToastProvider } from "@/components/ui/Toast";
import { LanguageProvider } from "@/context/LanguageContext";

import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: `${siteConfig.name} — WBPSC & WBCS Mock Test Platform`,
  description: "Mobile-first examination platform and PYQ analytics for WBCS, WB Police, and WBPSC aspirants.",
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
      <body className="min-h-full bg-slate-100/90 text-slate-900 antialiased selection:bg-emerald-500 selection:text-white font-sans flex flex-col">
        <LanguageProvider>
          <ToastProvider>
            <div className="flex-1 w-full">{children}</div>
          </ToastProvider>
          <Footer />
        </LanguageProvider>
      </body>
    </html>
  );
}
