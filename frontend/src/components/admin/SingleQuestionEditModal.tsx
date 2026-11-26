"use client";

import React, { useState, useEffect } from "react";
import { X, Check, AlertCircle, HelpCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { toast } from "@/components/ui/Toast";
import { getApiBaseUrl } from "@/lib/api-client";
import { QuestionRow } from "./types";

interface SingleQuestionEditModalProps {
  isOpen: boolean;
  questionIndex: number | null;
  initialQuestion: QuestionRow | null;
  onSave: (updatedQuestion: QuestionRow, index: number) => void;
  onClose: () => void;
}

export function SingleQuestionEditModal({
  isOpen,
  questionIndex,
  initialQuestion,
  onSave,
  onClose,
}: SingleQuestionEditModalProps) {
  const [formData, setFormData] = useState<QuestionRow>({
    statement_en: "",
    statement_bn: "",
    option_a_en: "",
    option_a_bn: "",
    option_b_en: "",
    option_b_bn: "",
    option_c_en: "",
    option_c_bn: "",
    option_d_en: "",
    option_d_bn: "",
    correct_option: "A",
    explanation_en: "",
    explanation_bn: "",
    difficulty: "MEDIUM",
  });

  const [activeTab, setActiveTab] = useState<"BOTH" | "EN" | "BN">("BOTH");
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationMsg, setTranslationMsg] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  useEffect(() => {
    if (initialQuestion) {
      setFormData({
        ...initialQuestion,
        statement_en: initialQuestion.statement_en ?? "",
        statement_bn: initialQuestion.statement_bn ?? "",
        option_a_en: initialQuestion.option_a_en ?? "",
        option_a_bn: initialQuestion.option_a_bn ?? "",
        option_b_en: initialQuestion.option_b_en ?? "",
        option_b_bn: initialQuestion.option_b_bn ?? "",
        option_c_en: initialQuestion.option_c_en ?? "",
        option_c_bn: initialQuestion.option_c_bn ?? "",
        option_d_en: initialQuestion.option_d_en ?? "",
        option_d_bn: initialQuestion.option_d_bn ?? "",
        explanation_en: initialQuestion.explanation_en ?? "",
        explanation_bn: initialQuestion.explanation_bn ?? "",
      });
      setTranslationMsg(null);
    }
  }, [initialQuestion]);

  const handleAutoTranslate = async () => {
    const hasEn = Boolean(formData.statement_en?.trim());
    const hasBn = Boolean(formData.statement_bn?.trim());

    if (!hasEn && !hasBn) {
      setTranslationMsg({
        type: "error",
        text: "Please provide either an English or Bengali question statement first before translating.",
      });
      return;
    }

    setIsTranslating(true);
    setTranslationMsg(null);

    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
      const customKey =
        typeof window !== "undefined" ? localStorage.getItem("admin_gemini_api_key") : "";

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token || ""}`,
      };
      if (customKey?.trim()) {
        headers["X-Gemini-Key"] = customKey.trim();
      }

      const res = await fetch(`${getApiBaseUrl()}/admin/translate-question`, {
        method: "POST",
        headers,
        body: JSON.stringify(formData),
      });

      if (!res.ok) {
        const errorJson = await res.json().catch(() => ({}));
        throw new Error(errorJson.detail || "Failed to translate question with Gemini AI.");
      }

      const translated: QuestionRow = await res.json();

      setFormData((prev) => ({
        ...prev,
        statement_en: translated.statement_en || prev.statement_en,
        statement_bn: translated.statement_bn || prev.statement_bn,
        option_a_en: translated.option_a_en || prev.option_a_en,
        option_a_bn: translated.option_a_bn || prev.option_a_bn,
        option_b_en: translated.option_b_en || prev.option_b_en,
        option_b_bn: translated.option_b_bn || prev.option_b_bn,
        option_c_en: translated.option_c_en || prev.option_c_en,
        option_c_bn: translated.option_c_bn || prev.option_c_bn,
        option_d_en: translated.option_d_en || prev.option_d_en,
        option_d_bn: translated.option_d_bn || prev.option_d_bn,
        explanation_en: translated.explanation_en || prev.explanation_en,
        explanation_bn: translated.explanation_bn || prev.explanation_bn,
      }));

      // Switch to split view so user can immediately inspect both languages
      setActiveTab("BOTH");

      setTranslationMsg({
        type: "success",
        text: "✨ Successfully expanded bilingual fields with Gemini 1.5 Flash!",
      });
      toast.success("Successfully expanded bilingual fields with AI!");
    } catch (err: any) {
      const msg = err.message || "Failed to auto-translate question.";
      setTranslationMsg({
        type: "error",
        text: msg,
      });
      toast.error(msg);
    } finally {
      setIsTranslating(false);
    }
  };

  if (!isOpen || questionIndex === null) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData, questionIndex);
  };

  const isBengaliMissing =
    !formData.statement_bn?.trim() ||
    !formData.option_a_bn?.trim() ||
    !formData.option_b_bn?.trim();

  const isEnglishMissing =
    !formData.statement_en?.trim() ||
    !formData.option_a_en?.trim() ||
    !formData.option_b_en?.trim();

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl border-2 border-slate-300 overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header: High Contrast Dark Header */}
        <div className="px-6 py-4 border-b-2 border-slate-200 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <span className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 font-black text-sm flex items-center justify-center shadow-xs">
              #{questionIndex + 1}
            </span>
            <div>
              <h2 className="text-base font-black text-white">
                Edit Question #{questionIndex + 1} (Bilingual Focus Mode)
              </h2>
              <p className="text-xs text-slate-300 font-medium">
                Review and refine statements, options A-D, and step-by-step mathematical solutions.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            {/* View Mode Toggle */}
            <div className="hidden sm:flex items-center bg-slate-800 p-1 rounded-xl text-xs font-bold border border-slate-700">
              <button
                type="button"
                onClick={() => setActiveTab("BOTH")}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  activeTab === "BOTH" ? "bg-amber-400 text-slate-950 shadow-xs" : "text-slate-300 hover:text-white"
                }`}
              >
                Split View (EN &amp; BN)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("EN")}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  activeTab === "EN" ? "bg-amber-400 text-slate-950 shadow-xs" : "text-slate-300 hover:text-white"
                }`}
              >
                English Only
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("BN")}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  activeTab === "BN" ? "bg-amber-400 text-slate-950 shadow-xs" : "text-slate-300 hover:text-white"
                }`}
              >
                বাংলা Only
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
              title="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quick Controls Bar: Correct Option & Difficulty with High Contrast Colors */}
          <div className="p-4 bg-slate-100 rounded-xl border-2 border-slate-300 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
            <div>
              <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1.5">
                Designate Correct Answer Key *
              </label>
              <div className="flex items-center space-x-2">
                {(["A", "B", "C", "D"] as const).map((opt) => {
                  const isSelected = formData.correct_option === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setFormData({ ...formData, correct_option: opt })}
                      className={`w-12 h-10 rounded-xl font-black text-sm transition-all flex items-center justify-center space-x-1 ${
                        isSelected
                          ? "bg-emerald-700 text-white shadow-md ring-2 ring-emerald-500 ring-offset-2 scale-105"
                          : "bg-white border-2 border-slate-300 text-slate-800 hover:bg-slate-200"
                      }`}
                    >
                      <span>{opt}</span>
                      {isSelected && <Check className="w-4 h-4 stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-3">
              <div>
                <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1.5">
                  Difficulty Level
                </label>
                <select
                  value={formData.difficulty}
                  onChange={(e) => setFormData({ ...formData, difficulty: e.target.value })}
                  className="px-3 py-2 text-xs font-black border-2 border-slate-300 rounded-xl bg-white text-slate-950 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                >
                  <option value="EASY">Easy (সহজ)</option>
                  <option value="MEDIUM">Medium (মাঝারি)</option>
                  <option value="HARD">Hard (কঠিন)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1.5 opacity-0">
                  AI Translation
                </label>
                <button
                  type="button"
                  disabled={isTranslating}
                  onClick={handleAutoTranslate}
                  className="flex items-center space-x-1.5 px-3.5 py-2 text-xs font-black bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                  title="Uses Gemini 1.5 Flash to automatically translate missing Bengali or English fields with formula preservation"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${isTranslating ? "animate-spin text-amber-300" : ""}`} />
                  <span>{isTranslating ? "Translating with AI..." : "✨ Auto-Translate Missing Fields"}</span>
                </button>
              </div>

              {isEnglishMissing && !isTranslating && (
                <div>
                  <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1.5 opacity-0">
                    Status
                  </label>
                  <div className="flex items-center space-x-1.5 text-blue-950 bg-blue-100 border-2 border-blue-300 px-3 py-2 rounded-xl text-xs font-black shadow-2xs">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 text-blue-800" />
                    <span>English missing!</span>
                  </div>
                </div>
              )}

              {isBengaliMissing && !isTranslating && (
                <div>
                  <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1.5 opacity-0">
                    Status
                  </label>
                  <div className="flex items-center space-x-1.5 text-amber-950 bg-amber-200 border-2 border-amber-400 px-3 py-2 rounded-xl text-xs font-black shadow-2xs">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-900" />
                    <span>Bengali missing!</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Translation Status Alert Banner */}
          {translationMsg && (
            <div
              className={`p-3 rounded-xl border-2 text-xs font-black flex items-center justify-between ${
                translationMsg.type === "success"
                  ? "bg-emerald-50 border-emerald-400 text-emerald-950"
                  : "bg-rose-50 border-rose-400 text-rose-950"
              }`}
            >
              <div className="flex items-center space-x-2">
                {translationMsg.type === "success" ? (
                  <Check className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-700 flex-shrink-0" />
                )}
                <span>{translationMsg.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setTranslationMsg(null)}
                className="p-1 hover:bg-black/10 rounded-md transition-colors"
                title="Dismiss message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Section 1: Question Statements */}
          <div className="space-y-2">
            <div className="flex items-center justify-between bg-slate-100 p-2 rounded-lg border border-slate-200">
              <label className="text-xs font-black text-slate-950 uppercase tracking-wider">
                1. Question Statement
              </label>
              <span className="text-[11px] font-bold text-slate-600">
                Supports math formulas &amp; conjunct consonants (যুক্তাক্ষর)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(activeTab === "BOTH" || activeTab === "EN") && (
                <div className="space-y-1">
                  <span className="text-xs font-black text-slate-900 block">English Statement</span>
                  <textarea
                    rows={3}
                    required={!formData.statement_bn?.trim()}
                    dir="ltr"
                    value={formData.statement_en ?? ""}
                    onChange={(e) => setFormData({ ...formData, statement_en: e.target.value })}
                    placeholder="Enter full English question statement..."
                    className="w-full p-3 text-xs sm:text-sm font-semibold border-2 border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-600 focus:border-blue-600 bg-white text-slate-950 placeholder:text-slate-400"
                  />
                </div>
              )}

              {(activeTab === "BOTH" || activeTab === "BN") && (
                <div className="space-y-1">
                  <span className="text-xs font-black text-slate-900 font-bengali block">
                    বাংলা প্রশ্ন (Bengali Statement)
                  </span>
                  <textarea
                    rows={3}
                    dir="ltr"
                    value={formData.statement_bn ?? ""}
                    onChange={(e) => setFormData({ ...formData, statement_bn: e.target.value })}
                    placeholder="সম্পূর্ণ বাংলা প্রশ্ন লিখুন..."
                    className="w-full p-3 text-xs sm:text-sm font-bold border-2 border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-600 focus:border-blue-600 bg-white text-slate-950 placeholder:text-slate-400 font-bengali leading-[1.68]"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Section 2: Four Options (A, B, C, D) with High Contrast Correct Highlight */}
          <div className="space-y-3">
            <div className="flex items-center justify-between bg-slate-100 p-2 rounded-lg border border-slate-200">
              <label className="text-xs font-black text-slate-950 uppercase tracking-wider">
                2. Options (A - D)
              </label>
              <span className="text-[11px] font-bold text-slate-600">
                Click "Mark as Correct Answer" to highlight that choice in solid green.
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { key: "A", enKey: "option_a_en", bnKey: "option_a_bn", label: "Option A" },
                { key: "B", enKey: "option_b_en", bnKey: "option_b_bn", label: "Option B" },
                { key: "C", enKey: "option_c_en", bnKey: "option_c_bn", label: "Option C" },
                { key: "D", enKey: "option_d_en", bnKey: "option_d_bn", label: "Option D" },
              ].map(({ key, enKey, bnKey, label }) => {
                const isCorrect = formData.correct_option === key;
                return (
                  <div
                    key={key}
                    className={`p-4 rounded-xl border-2 transition-all ${
                      isCorrect
                        ? "bg-emerald-50 border-emerald-600 ring-2 ring-emerald-500/40 shadow-sm"
                        : "bg-white border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="flex items-center space-x-2">
                        <span
                          className={`w-7 h-7 rounded-lg font-black text-xs flex items-center justify-center ${
                            isCorrect ? "bg-emerald-700 text-white" : "bg-slate-200 text-slate-800"
                          }`}
                        >
                          {key}
                        </span>
                        <span className="text-xs font-black text-slate-950">{label}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, correct_option: key })}
                        className={`text-xs font-black px-3 py-1 rounded-md flex items-center space-x-1.5 transition-all ${
                          isCorrect
                            ? "bg-emerald-700 text-white shadow-xs"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300"
                        }`}
                      >
                        {isCorrect ? (
                          <>
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                            <span>Correct Answer ✓</span>
                          </>
                        ) : (
                          <span>Mark as Correct</span>
                        )}
                      </button>
                    </div>

                    <div className="space-y-2">
                      {(activeTab === "BOTH" || activeTab === "EN") && (
                        <div>
                          <input
                            type="text"
                            dir="ltr"
                            value={(formData as any)[enKey]}
                            onChange={(e) =>
                              setFormData({ ...formData, [enKey]: e.target.value })
                            }
                            placeholder={`${label} (English)`}
                            className="w-full px-3 py-2 text-xs font-bold border-2 border-slate-300 rounded-lg focus:border-blue-600 focus:ring-1 focus:ring-blue-600 text-slate-950 bg-white"
                          />
                        </div>
                      )}

                      {(activeTab === "BOTH" || activeTab === "BN") && (
                        <div>
                          <input
                            type="text"
                            dir="ltr"
                            value={(formData as any)[bnKey] ?? ""}
                            onChange={(e) =>
                              setFormData({ ...formData, [bnKey]: e.target.value })
                            }
                            placeholder={`${label} (বাংলা)`}
                            className="w-full px-3 py-2 text-xs font-bold border-2 border-slate-300 rounded-lg font-bengali leading-[1.68] focus:border-blue-600 focus:ring-1 focus:ring-blue-600 text-slate-950 bg-white"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 3: Explanation / Solution */}
          <div className="space-y-2">
            <div className="flex items-center justify-between bg-slate-100 p-2 rounded-lg border border-slate-200">
              <label className="text-xs font-black text-slate-950 uppercase tracking-wider">
                3. Step-by-Step Solution &amp; Derivation
              </label>
              <span className="text-[11px] font-bold text-slate-600">
                Shown to students in Practice Mode &amp; Results
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(activeTab === "BOTH" || activeTab === "EN") && (
                <div className="space-y-1">
                  <span className="text-xs font-black text-slate-900 block">English Explanation</span>
                  <textarea
                    rows={3}
                    dir="ltr"
                    value={formData.explanation_en ?? ""}
                    onChange={(e) => setFormData({ ...formData, explanation_en: e.target.value })}
                    placeholder="Step-by-step mathematical derivation, shortcut formulas..."
                    className="w-full p-3 text-xs sm:text-sm font-semibold border-2 border-slate-300 rounded-xl focus:border-blue-600 focus:ring-2 focus:ring-blue-600 bg-white text-slate-950"
                  />
                </div>
              )}

              {(activeTab === "BOTH" || activeTab === "BN") && (
                <div className="space-y-1">
                  <span className="text-xs font-black text-slate-900 font-bengali block">
                    ব্যাখ্যা ও সমাধান (Bengali Explanation)
                  </span>
                  <textarea
                    rows={3}
                    dir="ltr"
                    value={formData.explanation_bn ?? ""}
                    onChange={(e) => setFormData({ ...formData, explanation_bn: e.target.value })}
                    placeholder="ধাপে ধাপে সমাধান ও সূত্র..."
                    className="w-full p-3 text-xs sm:text-sm font-bold border-2 border-slate-300 rounded-xl focus:border-blue-600 focus:ring-2 focus:ring-blue-600 bg-white text-slate-950 font-bengali leading-[1.68]"
                  />
                </div>
              )}
            </div>
          </div>
        </form>

        {/* Modal Footer: High Contrast Action Buttons */}
        <div className="px-6 py-4 border-t-2 border-slate-200 bg-slate-100 flex items-center justify-between">
          <p className="text-xs font-bold text-slate-700 hidden sm:block">
            Press <kbd className="px-2 py-0.5 bg-slate-200 border border-slate-300 rounded text-xs font-mono font-black text-slate-900">Esc</kbd> to cancel, or save to update the staging table.
          </p>

          <div className="flex items-center space-x-3 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-black text-slate-700 hover:text-slate-950 hover:bg-slate-200 border border-slate-300 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="px-5 py-2 text-xs font-black bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl shadow-sm flex items-center space-x-1.5 transition-all"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>Save Question Changes</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
