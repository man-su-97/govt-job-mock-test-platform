"use client";

import React, { useState } from "react";
import {
  Edit3,
  Trash2,
  CheckCircle,
  AlertTriangle,
  Search,
  Filter,
  Check,
  Sparkles,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { QuestionRow } from "./types";

interface QuestionPreviewTableProps {
  questions: QuestionRow[];
  onEdit: (index: number) => void;
  onDelete: (index: number) => void;
  onBulkDelete?: (indices: number[]) => void;
  onBulkSetDifficulty?: (indices: number[], difficulty: "EASY" | "MEDIUM" | "HARD") => void;
  onClearAll?: () => void;
  onAddQuestion?: () => void;
  onImportPdf?: () => void;
}

export function QuestionPreviewTable({
  questions,
  onEdit,
  onDelete,
  onBulkDelete,
  onBulkSetDifficulty,
  onClearAll,
  onAddQuestion,
  onImportPdf,
}: QuestionPreviewTableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterDifficulty, setFilterDifficulty] = useState<string>("ALL");
  const [filterBilingual, setFilterBilingual] = useState<
    "ALL" | "COMPLETE" | "MISSING_BN" | "MISSING_EN" | "NEEDS_REVIEW"
  >("ALL");
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);

  // Filter questions based on search & filter
  const filteredQuestions = questions
    .map((q, originalIndex) => ({ q, originalIndex }))
    .filter(({ q, originalIndex }) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchNumber = (originalIndex + 1).toString() === query;
        const matchEn = (q.statement_en || "").toLowerCase().includes(query);
        const matchBn = (q.statement_bn || "").toLowerCase().includes(query);
        if (!matchNumber && !matchEn && !matchBn) return false;
      }

      if (filterDifficulty !== "ALL" && q.difficulty !== filterDifficulty) {
        return false;
      }

      const isFullyBilingual =
        Boolean(q.statement_en?.trim()) &&
        Boolean(q.statement_bn?.trim()) &&
        Boolean(q.option_a_en?.trim()) &&
        Boolean(q.option_b_en?.trim()) &&
        Boolean(q.option_c_en?.trim()) &&
        Boolean(q.option_d_en?.trim()) &&
        Boolean(q.option_a_bn?.trim()) &&
        Boolean(q.option_b_bn?.trim()) &&
        Boolean(q.option_c_bn?.trim()) &&
        Boolean(q.option_d_bn?.trim());

      const hasAnyBn =
        Boolean(q.statement_bn?.trim()) ||
        Boolean(q.option_a_bn?.trim()) ||
        Boolean(q.option_b_bn?.trim()) ||
        Boolean(q.option_c_bn?.trim()) ||
        Boolean(q.option_d_bn?.trim());

      const hasAnyEn =
        Boolean(q.statement_en?.trim()) ||
        Boolean(q.option_a_en?.trim()) ||
        Boolean(q.option_b_en?.trim()) ||
        Boolean(q.option_c_en?.trim()) ||
        Boolean(q.option_d_en?.trim());

      if (filterBilingual === "COMPLETE") {
        if (!isFullyBilingual) return false;
      } else if (filterBilingual === "MISSING_BN") {
        if (isFullyBilingual || (hasAnyBn && !hasAnyEn)) return false;
      } else if (filterBilingual === "MISSING_EN") {
        if (isFullyBilingual || (hasAnyEn && !hasAnyBn)) return false;
      } else if (filterBilingual === "NEEDS_REVIEW") {
        if (!q.needs_review) return false;
      }

      return true;
    });

  const totalQuestions = questions.length;
  const needsReviewCount = questions.filter((q) => q.needs_review).length;
  const completeBilingualCount = questions.filter(
    (q) =>
      Boolean(q.statement_en?.trim()) &&
      Boolean(q.statement_bn?.trim()) &&
      Boolean(q.option_a_en?.trim()) &&
      Boolean(q.option_b_en?.trim()) &&
      Boolean(q.option_c_en?.trim()) &&
      Boolean(q.option_d_en?.trim()) &&
      Boolean(q.option_a_bn?.trim()) &&
      Boolean(q.option_b_bn?.trim()) &&
      Boolean(q.option_c_bn?.trim()) &&
      Boolean(q.option_d_bn?.trim())
  ).length;

  const isAllBilingual = totalQuestions > 0 && completeBilingualCount === totalQuestions;

  const filteredIndices = filteredQuestions.map((f) => f.originalIndex);
  const isAllFilteredSelected =
    filteredIndices.length > 0 &&
    filteredIndices.every((idx) => selectedIndices.includes(idx));

  const handleToggleSelectAll = () => {
    if (isAllFilteredSelected) {
      setSelectedIndices(selectedIndices.filter((idx) => !filteredIndices.includes(idx)));
    } else {
      const merged = Array.from(new Set([...selectedIndices, ...filteredIndices]));
      setSelectedIndices(merged);
    }
  };

  return (
    <div className="space-y-3">
      {/* Table Header Bar & Filter Controls: Crisp Light-Slate Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-100 text-slate-800 p-3.5 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center space-x-2.5">
          <span className="text-xs font-black tracking-wide text-slate-900 uppercase">
            Questions Preview ({questions.length})
          </span>
          {isAllBilingual ? (
            <span className="text-[11px] bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-0.5 rounded-full font-black shadow-2xs flex items-center gap-1">
              ✓ {completeBilingualCount}/{totalQuestions} Bilingual Complete
            </span>
          ) : (
            <span className="text-[11px] bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-full font-black shadow-2xs">
              {completeBilingualCount}/{totalQuestions} Bilingual
            </span>
          )}
        </div>

        {/* Filter and Search Inputs */}
        <div className="flex items-center space-x-2 text-xs">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search statements or #..."
              className="pl-8 pr-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 w-44 sm:w-56 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden font-medium"
            />
          </div>

          {/* Difficulty Filter */}
          <select
            value={filterDifficulty}
            onChange={(e) => setFilterDifficulty(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-bold border border-slate-300 rounded-lg bg-white text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
          >
            <option value="ALL">All Difficulties</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </select>

          {/* Bilingual Filter */}
          <select
            value={filterBilingual}
            onChange={(e) => setFilterBilingual(e.target.value as any)}
            className="px-2.5 py-1.5 text-xs font-bold border border-slate-300 rounded-lg bg-white text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
          >
            <option value="ALL">All Locales</option>
            <option value="COMPLETE">Bilingual Complete (EN + BN)</option>
            <option value="MISSING_BN">Missing Bengali ⚠️</option>
            <option value="MISSING_EN">Missing English ⚠️</option>
            {needsReviewCount > 0 && (
              <option value="NEEDS_REVIEW">⚠️ Needs Review ({needsReviewCount})</option>
            )}
          </select>

          {onClearAll && questions.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-bold text-rose-700 hover:text-white hover:bg-rose-600 border border-rose-300 bg-white px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              Clear All
            </button>
          )}
        </div>
      </div>

      {/* Bulk Operations Toolbar */}
      {selectedIndices.length > 0 && (
        <div className="bg-slate-900 text-white p-3 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-md border-2 border-blue-500 animate-in fade-in">
          <div className="flex items-center space-x-2">
            <span className="bg-blue-600 text-white text-xs font-black px-2.5 py-0.5 rounded-full shadow-xs">
              {selectedIndices.length} Questions Selected
            </span>
            <span className="text-xs text-slate-300 font-medium">
              Apply bulk operations to selected questions:
            </span>
          </div>

          <div className="flex items-center space-x-2 text-xs">
            <select
              onChange={(e) => {
                const diff = e.target.value as "EASY" | "MEDIUM" | "HARD";
                if (diff && onBulkSetDifficulty) {
                  onBulkSetDifficulty(selectedIndices, diff);
                }
                e.target.value = "";
              }}
              className="text-xs font-bold bg-slate-800 border border-slate-600 text-white rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-blue-500"
              defaultValue=""
            >
              <option value="" disabled>
                Set Difficulty...
              </option>
              <option value="EASY">Mark as EASY</option>
              <option value="MEDIUM">Mark as MEDIUM</option>
              <option value="HARD">Mark as HARD</option>
            </select>

            <button
              type="button"
              onClick={() => {
                if (
                  confirm(
                    `Are you sure you want to delete ${selectedIndices.length} questions from this mock test?`
                  )
                ) {
                  if (onBulkDelete) {
                    onBulkDelete(selectedIndices);
                    setSelectedIndices([]);
                  }
                }
              }}
              className="text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors shadow-xs"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Selected ({selectedIndices.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedIndices([])}
              className="text-xs text-slate-400 hover:text-white px-2 py-1 font-semibold"
            >
              Deselect All
            </button>
          </div>
        </div>
      )}

      {/* Spreadsheet Preview Grid Container with Horizontal Scroll & Sticky Columns */}
      <div className="w-full overflow-x-auto rounded-xl border border-slate-200 shadow-2xs bg-white">
        <table className="w-full text-left text-xs border-collapse">
          {/* Table Head: Crisp Light-Slate Header */}
          <thead className="bg-slate-100 text-slate-800 font-bold uppercase text-[11px] tracking-wider border-b border-slate-200 select-none">
            <tr>
              {/* Checkbox Column */}
              <th className="p-3 w-10 text-center sticky left-0 bg-slate-100 z-30 border-r border-slate-200">
                <input
                  type="checkbox"
                  checked={isAllFilteredSelected}
                  onChange={handleToggleSelectAll}
                  aria-label="Select all questions"
                  className="w-4 h-4 rounded text-blue-600 border-slate-300 bg-white focus:ring-blue-500 cursor-pointer"
                />
              </th>

              {/* Sticky Left Index Column */}
              <th className="p-3 w-12 text-center sticky left-10 bg-slate-100 text-indigo-700 font-bold z-20 border-r border-slate-200">
                #
              </th>

              {/* Question Statement Columns */}
              <th className="p-3 min-w-[220px] max-w-xs text-slate-700 font-bold">
                Statement (English)
              </th>
              <th className="p-3 min-w-[220px] max-w-xs font-bengali text-slate-700 font-bold">
                প্রশ্ন বিবরণী (বাংলা)
              </th>

              {/* Option Columns */}
              <th className="p-3 min-w-[150px] max-w-[200px] text-slate-700 font-bold">Option A</th>
              <th className="p-3 min-w-[150px] max-w-[200px] text-slate-700 font-bold">Option B</th>
              <th className="p-3 min-w-[150px] max-w-[200px] text-slate-700 font-bold">Option C</th>
              <th className="p-3 min-w-[150px] max-w-[200px] text-slate-700 font-bold">Option D</th>

              {/* Correct Key & Difficulty */}
              <th className="p-3 w-28 text-center text-slate-700 font-bold">Correct Key</th>
              <th className="p-3 w-24 text-center text-slate-700 font-bold">Difficulty</th>

              {/* Sticky Right Action Column */}
              <th className="p-3 w-28 text-center sticky right-0 bg-slate-100 text-slate-800 font-bold z-20 border-l border-slate-200 shadow-[-6px_0_10px_-2px_rgba(0,0,0,0.06)]">
                Actions
              </th>
            </tr>
          </thead>

          {/* Table Body */}
          <tbody className="divide-y divide-slate-200">
            {filteredQuestions.length === 0 ? (
              <tr>
                <td colSpan={11} className="p-10 text-center text-slate-600">
                  <div className="max-w-sm mx-auto space-y-3">
                    <p className="font-extrabold text-base text-slate-900">
                      {questions.length === 0 ? "No questions staged yet" : "No matching questions"}
                    </p>
                    <p className="text-xs text-slate-500 font-medium">
                      {questions.length === 0
                        ? "Upload a CSV/Excel sheet, use AI PDF ingestion, or add questions manually to get started."
                        : "No questions match your current search or filter criteria."}
                    </p>
                    {questions.length === 0 && (onImportPdf || onAddQuestion) && (
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                        {onImportPdf && (
                          <button
                            type="button"
                            onClick={onImportPdf}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center space-x-1.5 transition-colors cursor-pointer shadow-xs"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                            <span>Import via AI PDF</span>
                          </button>
                        )}
                        {onAddQuestion && (
                          <button
                            type="button"
                            onClick={onAddQuestion}
                            className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center space-x-1.5 transition-colors cursor-pointer shadow-xs"
                          >
                            <Plus className="w-3.5 h-3.5 text-slate-600" />
                            <span>Add Question Manually</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              filteredQuestions.map(({ q, originalIndex }) => {
                const hasBengali = !!q.statement_bn?.trim();
                const correct = q.correct_option?.toUpperCase() || "A";
                const isSelected = selectedIndices.includes(originalIndex);

                return (
                  <tr
                    key={originalIndex}
                    className={`transition-colors group ${
                      isSelected ? "bg-blue-50/70" : "hover:bg-slate-50"
                    }`}
                  >
                    {/* Checkbox Column */}
                    <td className="p-3 text-center sticky left-0 bg-white group-hover:bg-slate-50 border-r border-slate-200 z-20">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedIndices([...selectedIndices, originalIndex]);
                          } else {
                            setSelectedIndices(selectedIndices.filter((i) => i !== originalIndex));
                          }
                        }}
                        aria-label={`Select question ${originalIndex + 1}`}
                        className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
                      />
                    </td>

                    {/* Sticky Left Index Column */}
                    <td className="p-3 text-center font-black text-slate-900 sticky left-10 bg-white group-hover:bg-slate-50 border-r border-slate-200 z-10">
                      {originalIndex + 1}
                    </td>

                    {/* Statement (English): Truncated with High Contrast Text */}
                    <td className="p-3 min-w-[220px] max-w-xs">
                      {q.statement_en?.trim() ? (
                        <div className="flex items-center gap-1.5">
                          <span
                            className="block truncate max-w-xs font-bold text-slate-950"
                            title={q.statement_en}
                          >
                            {q.statement_en}
                          </span>
                          {(q.explanation_en?.trim() || q.explanation_bn?.trim()) && (
                            <span
                              className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200"
                              title="Step-by-step AI Solution generated"
                            >
                              AI Solved
                            </span>
                          )}
                          {q.needs_review && (
                            <span
                              className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-black bg-amber-100 text-amber-900 border border-amber-300"
                              title="Flagged: Answer key is ambiguous or requires review"
                            >
                              <AlertTriangle className="w-2.5 h-2.5 text-amber-600" />
                              Review
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 italic text-xs block">
                          Missing (Requires English Translation)
                        </span>
                      )}
                    </td>

                    {/* Statement (Bengali): Truncated with High Contrast Text */}
                    <td className="p-3 min-w-[220px] max-w-xs font-bengali leading-[1.68]">
                      {q.statement_bn?.trim() ? (
                        <span
                          className="block truncate max-w-xs font-bold text-slate-900"
                          title={q.statement_bn}
                        >
                          {q.statement_bn}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic text-xs font-sans block">
                          Missing (Requires Bengali Translation)
                        </span>
                      )}
                    </td>

                    {/* Option A */}
                    <td className="p-2 min-w-[150px] max-w-[200px]">
                      <div
                        className={`p-2 rounded-lg transition-all ${
                          correct === "A"
                            ? "bg-emerald-100 border-2 border-emerald-600 text-emerald-950 shadow-xs"
                            : "text-slate-800"
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          {correct === "A" && (
                            <span className="inline-flex items-center text-[10px] font-black bg-emerald-700 text-white px-1.5 py-0.2 rounded flex-shrink-0">
                              ✓ KEY
                            </span>
                          )}
                          {q.option_a_en?.trim() ? (
                            <span
                              className={`block truncate ${
                                correct === "A" ? "font-black text-emerald-950" : "font-semibold"
                              }`}
                              title={q.option_a_en}
                            >
                              {q.option_a_en}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-[11px] font-normal">
                              Missing EN
                            </span>
                          )}
                        </div>
                        {q.option_a_bn?.trim() ? (
                          <span
                            className={`block truncate text-[11px] font-bengali ${
                              correct === "A" ? "text-emerald-900 font-bold" : "text-slate-600"
                            }`}
                            title={q.option_a_bn}
                          >
                            {q.option_a_bn}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic text-[11px] font-sans block">
                            Missing BN
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Option B */}
                    <td className="p-2 min-w-[150px] max-w-[200px]">
                      <div
                        className={`p-2 rounded-lg transition-all ${
                          correct === "B"
                            ? "bg-emerald-100 border-2 border-emerald-600 text-emerald-950 shadow-xs"
                            : "text-slate-800"
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          {correct === "B" && (
                            <span className="inline-flex items-center text-[10px] font-black bg-emerald-700 text-white px-1.5 py-0.2 rounded flex-shrink-0">
                              ✓ KEY
                            </span>
                          )}
                          {q.option_b_en?.trim() ? (
                            <span
                              className={`block truncate ${
                                correct === "B" ? "font-black text-emerald-950" : "font-semibold"
                              }`}
                              title={q.option_b_en}
                            >
                              {q.option_b_en}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-[11px] font-normal">
                              Missing EN
                            </span>
                          )}
                        </div>
                        {q.option_b_bn?.trim() ? (
                          <span
                            className={`block truncate text-[11px] font-bengali ${
                              correct === "B" ? "text-emerald-900 font-bold" : "text-slate-600"
                            }`}
                            title={q.option_b_bn}
                          >
                            {q.option_b_bn}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic text-[11px] font-sans block">
                            Missing BN
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Option C */}
                    <td className="p-2 min-w-[150px] max-w-[200px]">
                      <div
                        className={`p-2 rounded-lg transition-all ${
                          correct === "C"
                            ? "bg-emerald-100 border-2 border-emerald-600 text-emerald-950 shadow-xs"
                            : "text-slate-800"
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          {correct === "C" && (
                            <span className="inline-flex items-center text-[10px] font-black bg-emerald-700 text-white px-1.5 py-0.2 rounded flex-shrink-0">
                              ✓ KEY
                            </span>
                          )}
                          {q.option_c_en?.trim() ? (
                            <span
                              className={`block truncate ${
                                correct === "C" ? "font-black text-emerald-950" : "font-semibold"
                              }`}
                              title={q.option_c_en}
                            >
                              {q.option_c_en}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-[11px] font-normal">
                              Missing EN
                            </span>
                          )}
                        </div>
                        {q.option_c_bn?.trim() ? (
                          <span
                            className={`block truncate text-[11px] font-bengali ${
                              correct === "C" ? "text-emerald-900 font-bold" : "text-slate-600"
                            }`}
                            title={q.option_c_bn}
                          >
                            {q.option_c_bn}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic text-[11px] font-sans block">
                            Missing BN
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Option D */}
                    <td className="p-2 min-w-[150px] max-w-[200px]">
                      <div
                        className={`p-2 rounded-lg transition-all ${
                          correct === "D"
                            ? "bg-emerald-100 border-2 border-emerald-600 text-emerald-950 shadow-xs"
                            : "text-slate-800"
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          {correct === "D" && (
                            <span className="inline-flex items-center text-[10px] font-black bg-emerald-700 text-white px-1.5 py-0.2 rounded flex-shrink-0">
                              ✓ KEY
                            </span>
                          )}
                          {q.option_d_en?.trim() ? (
                            <span
                              className={`block truncate ${
                                correct === "D" ? "font-black text-emerald-950" : "font-semibold"
                              }`}
                              title={q.option_d_en}
                            >
                              {q.option_d_en}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-[11px] font-normal">
                              Missing EN
                            </span>
                          )}
                        </div>
                        {q.option_d_bn?.trim() ? (
                          <span
                            className={`block truncate text-[11px] font-bengali ${
                              correct === "D" ? "text-emerald-900 font-bold" : "text-slate-600"
                            }`}
                            title={q.option_d_bn}
                          >
                            {q.option_d_bn}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic text-[11px] font-sans block">
                            Missing BN
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Correct Key Pill: High Contrast Solid Badge */}
                    <td className="p-3 text-center">
                      <span className="inline-block px-3 py-1 rounded-md text-xs font-black bg-emerald-700 text-white shadow-xs tracking-wider">
                        KEY {correct}
                      </span>
                    </td>

                    {/* Difficulty Pill: Standard WCAG AA Palette */}
                    <td className="p-3 text-center">
                      <span
                        className={`text-[11px] font-black px-2.5 py-1 rounded-md border ${
                          q.difficulty === "HARD"
                            ? "bg-rose-100 text-rose-950 border-rose-400"
                            : q.difficulty === "EASY"
                            ? "bg-emerald-100 text-emerald-950 border-emerald-400"
                            : "bg-amber-100 text-amber-950 border-amber-400"
                        }`}
                      >
                        {q.difficulty}
                      </span>
                    </td>

                    {/* Sticky Right Action Column: High Contrast Buttons */}
                    <td className="p-2.5 text-center sticky right-0 bg-white group-hover:bg-slate-50 border-l border-slate-200 z-10 shadow-[-6px_0_10px_-2px_rgba(0,0,0,0.08)]">
                      <div className="flex items-center justify-center space-x-1.5">
                        <button
                          type="button"
                          onClick={() => onEdit(originalIndex)}
                          className="px-3 py-1.5 text-xs font-black text-white bg-blue-600 hover:bg-blue-700 active:scale-95 rounded-lg transition-all shadow-xs flex items-center space-x-1"
                          title="Open full bilingual editor for this question"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(originalIndex)}
                          className="p-1.5 text-rose-700 hover:text-white hover:bg-rose-600 border border-rose-300 rounded-lg transition-all"
                          title="Delete question row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Table Footer Summary: Only show tips when questions exist */}
      {questions.length > 0 && (
        <div className="flex items-center justify-between text-xs font-bold text-slate-700 px-1">
          <span>
            Showing {filteredQuestions.length} of {questions.length} questions
          </span>
          <span className="hidden sm:inline text-slate-600">
            Tip: Horizontal scroll or trackpad lets you review all 8 options. Click{" "}
            <strong className="text-blue-700 underline font-black">Edit</strong> to open full bilingual focus mode.
          </span>
        </div>
      )}
    </div>
  );
}
