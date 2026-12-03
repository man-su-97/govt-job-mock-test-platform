"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Share2, MessageCircle, Link2, Check } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { buildExamSharePayload } from "@/lib/share-exam";
import { toast } from "@/components/ui/Toast";

export type ShareExamButtonVariant = "icon" | "pill" | "challenge";

export interface ShareExamButtonProps {
  examId: string;
  title: string;
  questionsCount?: number | null;
  durationMinutes?: number | null;
  totalMarks?: number | string | null;
  scoreText?: string | null;
  variant?: ShareExamButtonVariant;
  lang?: "en" | "bn";
  className?: string;
}

function isMobileShareDevice(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  if (typeof navigator.share !== "function") {
    return false;
  }
  const coarsePointer =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  const mobileUa = /Android|iPhone|iPad|iPod|IEMobile|Opera Mini/i.test(
    navigator.userAgent || ""
  );
  return coarsePointer || mobileUa;
}

async function copyTextToClipboard(value: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== "undefined") {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = value;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

export const ShareExamButton: React.FC<ShareExamButtonProps> = ({
  examId,
  title,
  questionsCount,
  durationMinutes,
  totalMarks,
  scoreText,
  variant = "icon",
  lang: explicitLang,
  className = "",
}) => {
  const { lang: contextLang } = useLanguage();
  const activeLang = explicitLang ?? contextLang;

  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const payload = useMemo(
    () =>
      buildExamSharePayload({
        examId,
        title,
        questionsCount,
        durationMinutes,
        totalMarks,
        scoreText,
        lang: activeLang,
      }),
    [examId, title, questionsCount, durationMinutes, totalMarks, scoreText, activeLang]
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleTriggerClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    if (isMobileShareDevice()) {
      try {
        await navigator.share({
          title: payload.title,
          text: payload.text,
          url: payload.url,
        });
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") {
          return;
        }
        // Fallback to popover menu if native share fails
      }
    }

    setIsOpen((prev) => !prev);
  };

  const handleOpenWhatsApp = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof window !== "undefined") {
      window.open(payload.whatsappUrl, "_blank", "noopener,noreferrer");
    }
    setIsOpen(false);
  };

  const handleCopyLink = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const ok = await copyTextToClipboard(payload.url);
    if (ok) {
      setCopied(true);
      toast.success(
        activeLang === "bn" ? "টেস্টের লিংক কপি হয়েছে!" : "Test link copied!"
      );
      setTimeout(() => setCopied(false), 2000);
    } else {
      toast.error(
        activeLang === "bn"
          ? "লিংক কপি করা যায়নি।"
          : "Could not copy test link."
      );
    }
    setIsOpen(false);
  };

  const whatsappLabel =
    activeLang === "bn" ? "হোয়াটসঅ্যাপে পাঠান" : "Send via WhatsApp";
  const copyLabel =
    activeLang === "bn" ? "ডাইরেক্ট লিংক কপি করুন" : "Copy Direct Link";
  const copiedLabel = activeLang === "bn" ? "কপি হয়েছে!" : "Copied!";

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex ${
        variant === "challenge" ? "w-full sm:w-auto" : "shrink-0"
      } ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {variant === "icon" && (
        <button
          type="button"
          onClick={handleTriggerClick}
          aria-label="Share test"
          aria-haspopup="menu"
          aria-expanded={isOpen}
          title={activeLang === "bn" ? "টেস্ট শেয়ার করুন" : "Share test"}
          data-testid="share-exam-icon-btn"
          className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer shrink-0"
        >
          <Share2 className="w-4 h-4 shrink-0" />
        </button>
      )}

      {variant === "pill" && (
        <button
          type="button"
          onClick={handleTriggerClick}
          aria-haspopup="menu"
          aria-expanded={isOpen}
          data-testid="share-exam-pill-btn"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 hover:bg-indigo-50/50 px-3 py-1.5 rounded-full shadow-2xs transition-colors cursor-pointer shrink-0"
        >
          <Share2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          <span className={activeLang === "bn" ? "font-bengali" : ""}>
            {activeLang === "bn" ? "শেয়ার করুন" : "Share"}
          </span>
        </button>
      )}

      {variant === "challenge" && (
        <button
          type="button"
          onClick={handleTriggerClick}
          aria-haspopup="menu"
          aria-expanded={isOpen}
          data-testid="share-exam-challenge-btn"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm shadow-emerald-600/20 transition-all active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span className={activeLang === "bn" ? "font-bengali" : ""}>
            {activeLang === "bn"
              ? "হোয়াটসঅ্যাপে চ্যালেঞ্জ করুন"
              : "Challenge on WhatsApp"}
          </span>
        </button>
      )}

      {isOpen && (
        <div
          role="menu"
          aria-label="Share options"
          className="absolute right-0 top-full mt-1.5 w-52 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 z-50 animate-in fade-in duration-100"
        >
          <button
            type="button"
            role="menuitem"
            onClick={handleOpenWhatsApp}
            data-testid="share-whatsapp-option"
            className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className={activeLang === "bn" ? "font-bengali" : ""}>
              {whatsappLabel}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={handleCopyLink}
            data-testid="share-copy-link-option"
            className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-800 flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <Link2 className="w-4 h-4 text-indigo-600 shrink-0" />
            )}
            <span className={activeLang === "bn" ? "font-bengali" : ""}>
              {copied ? copiedLabel : copyLabel}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

export default ShareExamButton;
