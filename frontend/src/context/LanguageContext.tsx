"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Language, TranslationKey, translations } from "@/i18n/translations";

export const LANGUAGE_STORAGE_KEY = "parikshagrid_lang";

export interface LanguageContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (key: TranslationKey) => string;
  pickLang: (enText?: string | null, bnText?: string | null) => string;
}

function createHelperFunctions(lang: Language) {
  const t = (key: TranslationKey): string => {
    return translations[lang][key] ?? translations.en[key] ?? key;
  };

  const pickLang = (enText?: string | null, bnText?: string | null): string => {
    const en = (enText ?? "").trim();
    const bn = (bnText ?? "").trim();
    if (lang === "bn") {
      return bn || en;
    }
    return en || bn;
  };

  return { t, pickLang };
}

const defaultHelpers = createHelperFunctions("en");

const defaultContextValue: LanguageContextValue = {
  lang: "en",
  setLang: () => {},
  toggleLang: () => {},
  t: defaultHelpers.t,
  pickLang: defaultHelpers.pickLang,
};

const LanguageContext = createContext<LanguageContextValue>(defaultContextValue);

export interface LanguageProviderProps {
  children: React.ReactNode;
  initialLang?: Language;
}

export const LanguageProvider: React.FC<LanguageProviderProps> = ({
  children,
  initialLang = "en",
}) => {
  const [lang, setLangState] = useState<Language>(initialLang);

  // Hydrate persisted language preference on client mount without causing SSR mismatch
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (saved === "bn" || saved === "en") {
        setLangState(saved);
        document.documentElement.lang = saved;
      } else {
        document.documentElement.lang = initialLang;
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [initialLang]);

  // Keep <html lang="..."> synced with active language
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const setLang = useCallback((nextLang: Language) => {
    setLangState(nextLang);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLang);
      } catch {}
    }
    if (typeof document !== "undefined") {
      document.documentElement.lang = nextLang;
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next: Language = prev === "en" ? "bn" : "en";
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
        } catch {}
      }
      if (typeof document !== "undefined") {
        document.documentElement.lang = next;
      }
      return next;
    });
  }, []);

  const value = useMemo<LanguageContextValue>(() => {
    const { t, pickLang } = createHelperFunctions(lang);
    return {
      lang,
      setLang,
      toggleLang,
      t,
      pickLang,
    };
  }, [lang, setLang, toggleLang]);

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
