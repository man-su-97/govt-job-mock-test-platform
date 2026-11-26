"use client";

import React, { useState, useRef } from "react";
import {
  X,
  Sparkles,
  FileText,
  Upload,
  AlertTriangle,
  CheckCircle,
  Loader2,
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { getApiBaseUrl } from "@/lib/api-client";
import { toast } from "@/components/ui/Toast";
import { ExamListItem } from "@/types";
import { QuestionRow } from "./types";
import { QuestionPreviewTable } from "./QuestionPreviewTable";
import { SingleQuestionEditModal } from "./SingleQuestionEditModal";

interface AdminPdfExtractorModalProps {
  isOpen: boolean;
  onClose: () => void;
  examList: ExamListItem[];
  currentExamId?: string;
  onSuccess: (examId: string, count: number) => void;
}

export function AdminPdfExtractorModal({
  isOpen,
  onClose,
  examList,
  currentExamId,
  onSuccess,
}: AdminPdfExtractorModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Workflow step: "UPLOAD" -> "REVIEW"
  const [step, setStep] = useState<"UPLOAD" | "REVIEW">("UPLOAD");

  // Upload Form State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetExamId, setTargetExamId] = useState<string>(
    currentExamId || (examList.length > 0 ? examList[0].id : "NEW_EXAM")
  );
  const [newExamTitleEn, setNewExamTitleEn] = useState<string>("");
  const [newExamTitleBn, setNewExamTitleBn] = useState<string>("");
  const [subjectTag, setSubjectTag] = useState<string>("");
  const [answerKeyHint, setAnswerKeyHint] = useState<string>("");

  // Extracted Questions & Review State
  const [extractedQuestions, setExtractedQuestions] = useState<QuestionRow[]>([]);
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [isCommitting, setIsCommitting] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Edit Modal State
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.name.toLowerCase().endsWith(".pdf")) {
        setStatusMsg({ type: "error", text: "Please select a valid .pdf question paper." });
        return;
      }
      setSelectedFile(file);
      setStatusMsg(null);

      // Auto-populate new exam title suggestions if empty
      const cleanName = file.name
        .replace(/\.[^/.]+$/, "")
        .replace(/[-_]+/g, " ")
        .trim();
      if (!newExamTitleEn) {
        setNewExamTitleEn(`${cleanName} (Mock Test)`);
      }
      if (!newExamTitleBn) {
        setNewExamTitleBn(`${cleanName} (মক টেস্ট)`);
      }
    }
  };

  const handleExtractQuestions = async () => {
    if (!selectedFile) {
      setStatusMsg({ type: "error", text: "Please select a PDF question paper to extract." });
      return;
    }

    setIsExtracting(true);
    setStatusMsg(null);

    const formData = new FormData();
    formData.append("file", selectedFile);
    if (targetExamId && targetExamId !== "NEW_EXAM") {
      formData.append("exam_id", targetExamId);
    }
    if (subjectTag.trim()) {
      formData.append("subject_tag", subjectTag.trim());
    }
    if (answerKeyHint.trim()) {
      formData.append("answer_key_page_hint", answerKeyHint.trim());
    }

    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
      const res = await fetch(`${getApiBaseUrl()}/admin/ingest-pdf/preview`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to extract questions from PDF.");
      }

      const data = await res.json();
      const rawQuestions: QuestionRow[] = data.questions || [];
      if (rawQuestions.length === 0) {
        throw new Error("No questions could be extracted from this document.");
      }

      setExtractedQuestions(rawQuestions);
      setStep("REVIEW");
      const succMsg = `Extracted ${rawQuestions.length} questions successfully! Review and edit before saving.`;
      setStatusMsg({
        type: "success",
        text: succMsg,
      });
      toast.success(succMsg);
    } catch (err: any) {
      const errMsg = err.message || "Failed to extract questions with GPT-4o-mini.";
      setStatusMsg({
        type: "error",
        text: errMsg,
      });
      toast.error(errMsg);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleSaveAndImport = async () => {
    if (extractedQuestions.length === 0) {
      setStatusMsg({ type: "error", text: "No questions to import." });
      toast.error("No questions to import.");
      return;
    }

    setIsCommitting(true);
    setStatusMsg(null);

    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
      let finalExamId = targetExamId;

      // Case 1: Create New Mock Test from PDF
      if (targetExamId === "NEW_EXAM") {
        const setupPayload = {
          title_en: newExamTitleEn.trim() || `${selectedFile?.name || "PYQ"} Exam`,
          title_bn: newExamTitleBn.trim() || `${selectedFile?.name || "PYQ"} পরীক্ষা`,
          exam_type: "FULL_MOCK",
          duration_minutes: Math.max(15, Math.round(extractedQuestions.length * 1.2)),
          total_marks: extractedQuestions.length,
          positive_marks_per_question: 1.0,
          negative_marks_per_question: 0.25,
          pass_percentage: 40.0,
          is_published: false,
          is_free: false,
          questions: extractedQuestions,
        };

        const setupRes = await fetch(`${getApiBaseUrl()}/admin/mock-tests/setup`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(setupPayload),
        });

        if (!setupRes.ok) {
          const err = await setupRes.json().catch(() => ({}));
          throw new Error(err.detail || "Failed to create new mock test.");
        }

        const createdExam = await setupRes.json();
        finalExamId = createdExam.id;
      } else {
        // Case 2: Commit into Existing Mock Test
        const commitPayload = {
          exam_id: targetExamId,
          questions: extractedQuestions,
          clear_existing: true,
        };

        const commitRes = await fetch(`${getApiBaseUrl()}/admin/ingest-pdf/commit`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(commitPayload),
        });

        if (!commitRes.ok) {
          const err = await commitRes.json().catch(() => ({}));
          throw new Error(err.detail || "Failed to commit questions to exam.");
        }
      }

      onSuccess(finalExamId, extractedQuestions.length);
      onClose();
    } catch (err: any) {
      const errMsg = err.message || "Failed to commit questions to target exam.";
      setStatusMsg({
        type: "error",
        text: errMsg,
      });
      toast.error(errMsg);
    } finally {
      setIsCommitting(false);
    }
  };

  const handleEditRow = (index: number) => {
    setEditingIndex(index);
    setIsEditModalOpen(true);
  };

  const handleDeleteRow = (index: number) => {
    setExtractedQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleBulkDelete = (indices: number[]) => {
    setExtractedQuestions((prev) => prev.filter((_, i) => !indices.includes(i)));
  };

  const handleBulkSetDifficulty = (indices: number[], difficulty: "EASY" | "MEDIUM" | "HARD") => {
    setExtractedQuestions((prev) =>
      prev.map((q, i) => (indices.includes(i) ? { ...q, difficulty } : q))
    );
  };

  const handleSaveQuestionRow = (updated: QuestionRow, index: number) => {
    setExtractedQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...updated, needs_review: false } : q))
    );
    setIsEditModalOpen(false);
    setEditingIndex(null);
  };

  const needsReviewCount = extractedQuestions.filter((q) => q.needs_review).length;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
      >
        <div className="bg-white w-full max-w-5xl max-h-[92vh] rounded-2xl shadow-2xl border-2 border-slate-300 flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b-2 border-slate-800 shrink-0">
            <div className="flex items-center space-x-3">
              <span className="p-2 bg-indigo-600 text-white rounded-xl shadow-xs">
                <Sparkles className="w-5 h-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-white">
                    AI PDF Question Ingestion (GPT-4o-mini)
                  </h3>
                  <span className="text-[10px] font-black bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 px-2 py-0.5 rounded-md">
                    Bilingual WBPSC Parser
                  </span>
                </div>
                <p className="text-xs text-slate-300 font-medium">
                  Upload PYQ/mock question papers, extract MCQs, and generate verified bilingual solutions.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isExtracting || isCommitting}
              className="text-slate-400 hover:text-white p-1.5 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Status Message */}
          {statusMsg && (
            <div
              className={`px-6 py-2.5 text-xs font-bold border-b flex items-center gap-2 shrink-0 ${
                statusMsg.type === "success"
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-rose-50 text-rose-800 border-rose-200"
              }`}
            >
              {statusMsg.type === "success" ? (
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Modal Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {step === "UPLOAD" ? (
              <div className="max-w-2xl mx-auto space-y-6">
                {/* Target Exam Selector */}
                <div className="space-y-2">
                  <label className="text-xs font-black text-slate-900 block">
                    1. Select Destination Mock Test
                  </label>
                  <select
                    value={targetExamId}
                    onChange={(e) => setTargetExamId(e.target.value)}
                    className="w-full text-xs font-bold p-3 bg-slate-50 border-2 border-slate-300 rounded-xl focus:border-indigo-600 focus:outline-none"
                  >
                    <option value="NEW_EXAM">➕ Create New Mock Test from this PDF</option>
                    <optgroup label="Import into Existing Test (Overwrites Questions)">
                      {examList.map((exam) => (
                        <option key={exam.id} value={exam.id}>
                          {exam.title_en} ({exam.question_count} Qs) — {exam.is_published ? "LIVE" : "DRAFT"}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                {/* If New Exam Chosen, Provide Titles */}
                {targetExamId === "NEW_EXAM" && (
                  <div className="p-4 bg-indigo-50/50 border border-indigo-200 rounded-xl space-y-3">
                    <span className="text-xs font-bold text-indigo-950 block">
                      New Mock Test Details:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-700 block mb-1">
                          Test Title (English) *
                        </label>
                        <input
                          type="text"
                          value={newExamTitleEn}
                          onChange={(e) => setNewExamTitleEn(e.target.value)}
                          placeholder="e.g. WBPSC Clerkship 2024 Shift 1 Mock"
                          className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 font-medium"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-700 block mb-1">
                          Test Title (Bengali) *
                        </label>
                        <input
                          type="text"
                          value={newExamTitleBn}
                          onChange={(e) => setNewExamTitleBn(e.target.value)}
                          placeholder="e.g. ডাব্লিউবিপিএসসি ক্লার্কশিপ ২০২৪ শিফট ১ মক"
                          className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 font-medium font-bengali"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* File Upload Dropzone */}
                <div className="space-y-2">
                  <label className="text-xs font-black text-slate-900 block">
                    2. Upload Question Paper PDF
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${
                      selectedFile
                        ? "border-indigo-500 bg-indigo-50/30"
                        : "border-slate-300 hover:border-indigo-500 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="p-3 bg-indigo-100 text-indigo-700 rounded-2xl">
                        {selectedFile ? <FileText className="w-8 h-8" /> : <Upload className="w-8 h-8" />}
                      </div>
                      {selectedFile ? (
                        <div>
                          <p className="text-sm font-black text-slate-900">{selectedFile.name}</p>
                          <p className="text-xs text-slate-500 font-medium">
                            {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • Ready for AI extraction
                          </p>
                          <span className="text-[11px] font-bold text-indigo-600 underline mt-1 inline-block">
                            Click to change file
                          </span>
                        </div>
                      ) : (
                        <div>
                          <p className="text-sm font-bold text-slate-800">
                            Click to browse or drop WBPSC question paper PDF
                          </p>
                          <p className="text-xs text-slate-500 font-medium mt-1">
                            Supports multi-page PYQ papers with Bengali or English MCQs
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Optional Configuration Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-800 block">
                      Target Subject / Domain (Optional)
                    </label>
                    <input
                      type="text"
                      value={subjectTag}
                      onChange={(e) => setSubjectTag(e.target.value)}
                      placeholder="e.g. General Studies / Arithmetic"
                      className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:border-indigo-600 font-medium"
                    />
                    <span className="text-[10px] text-slate-500 block">
                      Helps AI contextualize syllabus &amp; explanations
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-800 block">
                      Answer Key Page Hint (Optional)
                    </label>
                    <input
                      type="text"
                      value={answerKeyHint}
                      onChange={(e) => setAnswerKeyHint(e.target.value)}
                      placeholder="e.g. Last page or Page 16"
                      className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:border-indigo-600 font-medium"
                    />
                    <span className="text-[10px] text-slate-500 block">
                      Auto-detected if on last 3 pages
                    </span>
                  </div>
                </div>

                {/* Submit Action */}
                <div className="pt-2">
                  <Button
                    type="button"
                    disabled={!selectedFile || isExtracting}
                    onClick={handleExtractQuestions}
                    variant="primary"
                    className="w-full py-3 text-xs font-black shadow-md flex items-center justify-center space-x-2 bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                  >
                    {isExtracting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        <span>Parsing PDF &amp; Generating Bilingual Solutions with GPT-4o-mini...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 mr-2" />
                        <span>Extract Questions with GPT-4o-mini</span>
                        <ArrowRight className="w-4 h-4 ml-1" />
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ) : (
              /* Phase 2: Review & Edit Table */
              <div className="space-y-4">
                {/* Stats & Notification Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-100 rounded-xl border border-slate-200">
                  <div className="flex items-center space-x-3">
                    <span className="text-xs font-black text-slate-900">
                      Total Extracted: {extractedQuestions.length} Questions
                    </span>
                    {needsReviewCount > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-900 border border-amber-300">
                        <AlertTriangle className="w-3 h-3 text-amber-600" />
                        {needsReviewCount} flagged for review
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-100 text-emerald-900 border border-emerald-300">
                        <CheckCircle className="w-3 h-3 text-emerald-600" />
                        All answer keys verified
                      </span>
                    )}
                  </div>

                  <span className="text-xs text-slate-500 font-medium">
                    All numbers in Bengali standardized to English digits (0-9)
                  </span>
                </div>

                {/* Interactive Question Preview Table */}
                <QuestionPreviewTable
                  questions={extractedQuestions}
                  onEdit={handleEditRow}
                  onDelete={handleDeleteRow}
                  onBulkDelete={handleBulkDelete}
                  onBulkSetDifficulty={handleBulkSetDifficulty}
                  onClearAll={() => setExtractedQuestions([])}
                />
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-4 bg-slate-100 border-t-2 border-slate-200 flex items-center justify-between shrink-0">
            {step === "REVIEW" ? (
              <>
                <button
                  type="button"
                  disabled={isCommitting}
                  onClick={() => setStep("UPLOAD")}
                  className="px-4 py-2 text-xs font-bold text-slate-700 hover:text-slate-950 hover:bg-slate-200 border border-slate-300 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Upload</span>
                </button>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    disabled={isCommitting}
                    onClick={onClose}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors"
                  >
                    Cancel
                  </button>

                  <Button
                    type="button"
                    disabled={extractedQuestions.length === 0 || isCommitting}
                    onClick={handleSaveAndImport}
                    variant="primary"
                    className="text-xs font-black px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm flex items-center gap-2 cursor-pointer"
                  >
                    {isCommitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Importing Questions to Database...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle className="w-4 h-4" />
                        <span>
                          Save &amp; Import to Exam ({extractedQuestions.length} Questions)
                        </span>
                      </>
                    )}
                  </Button>
                </div>
              </>
            ) : (
              <div className="w-full flex justify-end">
                <button
                  type="button"
                  disabled={isExtracting}
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-bold text-slate-700 hover:text-slate-950 hover:bg-slate-200 border border-slate-300 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row Edit Modal */}
      <SingleQuestionEditModal
        isOpen={isEditModalOpen}
        questionIndex={editingIndex}
        initialQuestion={editingIndex !== null ? extractedQuestions[editingIndex] : null}
        onSave={handleSaveQuestionRow}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingIndex(null);
        }}
      />
    </>
  );
}
