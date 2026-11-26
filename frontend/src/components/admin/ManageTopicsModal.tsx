"use client";

import React, { useState, useEffect } from "react";
import {
  Tag,
  Plus,
  Trash2,
  Search,
  X,
  Check,
  Loader2,
  AlertCircle,
  Layers,
  Calculator,
  Languages,
  BrainCircuit,
  Globe,
  RotateCcw,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { TopicItem } from "@/types";
import { toast } from "@/components/ui/Toast";

interface ManageTopicsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTopicsChanged?: () => void;
}

const SUBJECT_OPTIONS = [
  { key: "all", label: "All Subjects", icon: Layers },
  { key: "Math", label: "Math (গণিত)", icon: Calculator },
  { key: "English", label: "English (ইংরেজি)", icon: Languages },
  { key: "Reasoning", label: "Reasoning (রিজনিং)", icon: BrainCircuit },
  { key: "GK", label: "General Studies / GK (সাধারণ জ্ঞান)", icon: Globe },
];

export function ManageTopicsModal({
  isOpen,
  onClose,
  onTopicsChanged,
}: ManageTopicsModalProps) {
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Creation State
  const [isCreating, setIsCreating] = useState(false);
  const [createSubject, setCreateSubject] = useState("Math");
  const [createNameEn, setCreateNameEn] = useState("");
  const [createNameBn, setCreateNameBn] = useState("");
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);

  // Deletion State
  const [deletingName, setDeletingName] = useState<string | null>(null);

  const fetchTopics = async () => {
    setIsLoading(true);
    try {
      const data = await apiClient.getAdminTopics(
        selectedSubject !== "all" ? selectedSubject : undefined
      );
      setTopics(data || []);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load topics.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchTopics();
      setErrorMsg(null);
    }
  }, [isOpen, selectedSubject]);

  if (!isOpen) return null;

  const handleStartCreate = () => {
    setIsCreating(true);
    setCreateNameEn("");
    setCreateNameBn("");
    setCreateSubject(selectedSubject !== "all" ? selectedSubject : "Math");
    setErrorMsg(null);
  };

  const handleCancelCreate = () => {
    setIsCreating(false);
    setCreateNameEn("");
    setCreateNameBn("");
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = createNameEn.trim();
    if (!cleanName) return;

    setIsSubmittingCreate(true);
    setErrorMsg(null);

    try {
      await apiClient.createAdminTopic({
        name_en: cleanName,
        name_bn: createNameBn.trim() || null,
        subject: createSubject,
      });

      const msg = `Topic "${cleanName}" created successfully for ${createSubject}!`;
      toast.success(msg);
      handleCancelCreate();
      await fetchTopics();
      onTopicsChanged?.();
    } catch (err: any) {
      const errMsg = err.message || "Failed to create topic.";
      setErrorMsg(errMsg);
      toast.error(errMsg);
    } finally {
      setIsSubmittingCreate(false);
    }
  };

  const handleDelete = async (topic: TopicItem) => {
    const confirmed = window.confirm(
      `Are you sure you want to remove topic "${topic.name_en}" from the topic library?`
    );
    if (!confirmed) return;

    setDeletingName(topic.name_en);
    setErrorMsg(null);

    try {
      await apiClient.deleteAdminTopic(topic.id || topic.name_en);
      const msg = `Topic "${topic.name_en}" removed from library.`;
      toast.success(msg);
      await fetchTopics();
      onTopicsChanged?.();
    } catch (err: any) {
      const errMsg = err.message || "Failed to delete topic.";
      setErrorMsg(errMsg);
      toast.error(errMsg);
    } finally {
      setDeletingName(null);
    }
  };

  const filteredTopics = topics.filter((t) => {
    const query = searchTerm.toLowerCase().trim();
    if (!query) return true;
    return (
      t.name_en.toLowerCase().includes(query) ||
      (t.name_bn && t.name_bn.toLowerCase().includes(query)) ||
      (t.subject && t.subject.toLowerCase().includes(query))
    );
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-brand-primary text-white flex items-center justify-center shadow-sm">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                Topic &amp; Chapter Library / অধ্যায় লাইব্রেরি
              </h2>
              <p className="text-xs text-slate-500">
                Create and manage reusable topics for mock exams and chapter practice
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Banner */}
        {errorMsg && (
          <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="p-1 hover:bg-red-100 rounded text-red-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Subject Filter Pills */}
        <div className="px-6 pt-4 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {SUBJECT_OPTIONS.map((subj) => {
            const isSelected = selectedSubject === subj.key;
            const Icon = subj.icon;
            return (
              <button
                key={subj.key}
                type="button"
                onClick={() => setSelectedSubject(subj.key)}
                className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer select-none ${
                  isSelected
                    ? "bg-brand-primary text-white shadow-xs font-bold"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isSelected ? "text-white" : "text-slate-500"}`} />
                <span>{subj.label}</span>
              </button>
            );
          })}
        </div>

        {/* Search & Actions Bar */}
        <div className="p-4 sm:p-6 pb-2 flex flex-col sm:flex-row items-center gap-3 justify-between">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search topics by name..."
              className="w-full pl-9 pr-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-brand-primary focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleStartCreate}
            className="w-full sm:w-auto px-4 py-2 bg-brand-primary hover:bg-brand-primary-dark text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Topic</span>
          </button>
        </div>

        {/* Inline Creation Form */}
        {isCreating && (
          <form
            onSubmit={handleCreateSubmit}
            className="mx-6 my-2 p-4 bg-indigo-50/60 border-2 border-brand-primary/30 rounded-2xl space-y-3 animate-in fade-in zoom-in-95 duration-100"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-brand-primary uppercase tracking-wider flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" />
                <span>Add Dynamic Chapter Topic</span>
              </span>
              <button
                type="button"
                onClick={handleCancelCreate}
                className="p-1 hover:bg-indigo-100 rounded text-slate-500"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Subject *
                </label>
                <select
                  value={createSubject}
                  onChange={(e) => setCreateSubject(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-xl bg-white text-slate-900 focus:border-brand-primary focus:outline-none"
                >
                  <option value="Math">Math (গণিত)</option>
                  <option value="English">English (ইংরেজি)</option>
                  <option value="Reasoning">Reasoning (রিজনিং)</option>
                  <option value="GK">General Studies / GK (সাধারণ জ্ঞান)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Topic Name (English) *
                </label>
                <input
                  type="text"
                  required
                  value={createNameEn}
                  onChange={(e) => setCreateNameEn(e.target.value)}
                  placeholder="e.g. Compound Interest"
                  className="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-xl bg-white text-slate-900 focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Topic Name (Bengali)
                </label>
                <input
                  type="text"
                  value={createNameBn}
                  onChange={(e) => setCreateNameBn(e.target.value)}
                  placeholder="e.g. চক্রবৃদ্ধি সুদ"
                  className="w-full px-3 py-2 text-xs font-bold font-bengali border border-slate-300 rounded-xl bg-white text-slate-900 focus:border-brand-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleCancelCreate}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingCreate || !createNameEn.trim()}
                className="px-4 py-1.5 bg-brand-primary hover:bg-brand-primary-dark text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {isSubmittingCreate ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Save Topic</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Topics Table / List */}
        <div className="flex-1 overflow-y-auto px-6 py-2 min-h-[250px]">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-brand-primary" />
              <span className="text-xs">Loading topics...</span>
            </div>
          ) : filteredTopics.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No topics found. Click &quot;Add New Topic&quot; to register your first topic.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredTopics.map((topic) => (
                <div
                  key={topic.slug || topic.name_en}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 px-2 rounded-xl transition-colors"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 text-brand-primary flex items-center justify-center shrink-0">
                      <Tag className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-slate-900 truncate">
                          {topic.name_en}
                        </span>
                        {topic.name_bn && topic.name_bn !== topic.name_en && (
                          <span className="font-bengali text-xs text-slate-500">
                            ({topic.name_bn})
                          </span>
                        )}
                        <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                          {topic.subject || "Math"}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5 truncate">
                        slug: {topic.slug} • {topic.exam_count || 0} associated mock tests
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={deletingName === topic.name_en}
                    onClick={() => handleDelete(topic)}
                    aria-label={`Delete ${topic.name_en}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0 disabled:opacity-40"
                  >
                    {deletingName === topic.name_en ? (
                      <Loader2 className="w-4 h-4 animate-spin text-red-600" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs">
          <span className="text-slate-500 font-medium">
            Total {filteredTopics.length} dynamic topics in library
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
