"use client";

import React from "react";
import { useLanguage } from "@/context/LanguageContext";

export interface LanguageToggleProps {
  className?: string;
}

export const LanguageToggle: React.FC<LanguageToggleProps> = ({ className = "" }) => {
  const { lang, setLang } = useLanguage();

  return (
    <div
      role="group"
      aria-label="Language switcher"
      data-testid="language-toggle"
      className={`inline-flex items-center p-0.5 rounded-full bg-slate-100 border border-slate-200 select-none shrink-0 ${className}`}
    >
      <button
        type="button"
        onClick={() => setLang("en")}
        aria-pressed={lang === "en"}
        data-testid="lang-btn-en"
        className={`px-2.5 py-1 rounded-full text-[11px] font-bold leading-none transition-all cursor-pointer min-h-[28px] flex items-center justify-center ${
          lang === "en"
            ? "bg-brand-primary text-white shadow-sm"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang("bn")}
        aria-pressed={lang === "bn"}
        data-testid="lang-btn-bn"
        className={`px-2.5 py-1 rounded-full text-[11px] font-bold font-bengali leading-none transition-all cursor-pointer min-h-[28px] flex items-center justify-center ${
          lang === "bn"
            ? "bg-brand-primary text-white shadow-sm"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        বাংলা
      </button>
    </div>
  );
};

export default LanguageToggle;
