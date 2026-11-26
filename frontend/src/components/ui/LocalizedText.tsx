"use client";

import React from "react";
import { useLanguage } from "@/context/LanguageContext";

interface LocalizedTextProps {
  en: string;
  bn?: string | null;
}

/**
 * Renders text strictly in the active UI language for Server Component pages.
 */
export function LocalizedText({ en, bn }: LocalizedTextProps) {
  const { pickLang } = useLanguage();
  return <>{pickLang(en, bn)}</>;
}
