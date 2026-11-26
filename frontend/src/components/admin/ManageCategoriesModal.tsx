"use client";

import React, { useState, useEffect } from "react";
import {
  Tag,
  Plus,
  Edit2,
  Trash2,
  Search,
  X,
  Check,
  Loader2,
  AlertCircle,
  HelpCircle,
  Layers,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { CategoryHierarchy } from "@/types";
import { toast } from "@/components/ui/Toast";

interface ManageCategoriesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCategoriesChanged?: () => void;
}

export function ManageCategoriesModal({
  isOpen,
  onClose,
  onCategoriesChanged,
}: ManageCategoriesModalProps) {
  const [categories, setCategories] = useState<CategoryHierarchy[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Creation State
  const [isCreating, setIsCreating] = useState(false);
  const [createNameEn, setCreateNameEn] = useState("");
  const [createNameBn, setCreateNameBn] = useState("");
  const [createSlug, setCreateSlug] = useState("");
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);

  // Edit State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNameEn, setEditNameEn] = useState("");
  const [editNameBn, setEditNameBn] = useState("");
  const [editSlug, setEditSlug] = useState("");
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  // Deletion State
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchCategories = async () => {
    setIsLoading(true);
    try {
      const data = await apiClient.getCategories();
      setCategories(data || []);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load exam tags.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchCategories();
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [isOpen]);

  // Auto-clear success message after 4s
  useEffect(() => {
    if (successMsg) {
      const timer = setTimeout(() => setSuccessMsg(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [successMsg]);

  if (!isOpen) return null;

  const handleStartCreate = () => {
    setIsCreating(true);
    setCreateNameEn("");
    setCreateNameBn("");
    setCreateSlug("");
    setErrorMsg(null);
  };

  const handleCancelCreate = () => {
    setIsCreating(false);
    setCreateNameEn("");
    setCreateNameBn("");
    setCreateSlug("");
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createNameEn.trim()) return;

    const generatedSlug = (createSlug || createNameEn)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    setIsSubmittingCreate(true);
    setErrorMsg(null);

    try {
      await apiClient.createCategory({
        name_en: createNameEn.trim(),
        name_bn: createNameBn.trim() || null,
        slug: generatedSlug,
      });
      const msg = `Exam tag "${createNameEn.trim()}" created successfully!`;
      setSuccessMsg(msg);
      toast.success(msg);
      handleCancelCreate();
      await fetchCategories();
      onCategoriesChanged?.();
    } catch (err: any) {
      const errMsg = err.message || "Failed to create exam tag.";
      setErrorMsg(errMsg);
      toast.error(errMsg);
    } finally {
      setIsSubmittingCreate(false);
    }
  };

  const handleStartEdit = (cat: CategoryHierarchy) => {
    setEditingId(cat.id);
    setEditNameEn(cat.name_en);
    setEditNameBn(cat.name_bn || "");
    setEditSlug(cat.slug);
    setErrorMsg(null);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditNameEn("");
    setEditNameBn("");
    setEditSlug("");
  };

  const handleEditSubmit = async (cat: CategoryHierarchy) => {
    if (!editNameEn.trim()) return;

    const generatedSlug = (editSlug || editNameEn)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    setIsSubmittingEdit(true);
    setErrorMsg(null);

    try {
      await apiClient.updateCategory(cat.slug || cat.id, {
        name_en: editNameEn.trim(),
        name_bn: editNameBn.trim() || null,
        slug: generatedSlug,
      });
      const msg = `Exam tag "${editNameEn.trim()}" updated successfully!`;
      setSuccessMsg(msg);
      toast.success(msg);
      handleCancelEdit();
      await fetchCategories();
      onCategoriesChanged?.();
    } catch (err: any) {
      const errMsg = err.message || "Failed to update exam tag.";
      setErrorMsg(errMsg);
      toast.error(errMsg);
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handleDelete = async (cat: CategoryHierarchy) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete exam tag "${cat.name_en}"?\n\nDeleting this tag will safely remove it from all mock tests. Existing mock tests and student results will NOT be deleted.`
    );
    if (!confirmed) return;

    setDeletingId(cat.id);
    setErrorMsg(null);

    try {
      await apiClient.deleteCategory(cat.slug || cat.id);
      const msg = `Exam tag "${cat.name_en}" deleted successfully.`;
      setSuccessMsg(msg);
      toast.success(msg);
      await fetchCategories();
      onCategoriesChanged?.();
    } catch (err: any) {
      const errMsg = err.message || "Failed to delete exam tag.";
      setErrorMsg(errMsg);
      toast.error(errMsg);
    } finally {
      setDeletingId(null);
    }
  };

  const filteredCategories = categories.filter((cat) => {
    const query = searchTerm.toLowerCase().trim();
    if (!query) return true;
    return (
      cat.name_en.toLowerCase().includes(query) ||
      (cat.name_bn && cat.name_bn.toLowerCase().includes(query)) ||
      cat.slug.toLowerCase().includes(query)
    );
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150"
    >
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border-2 border-slate-300 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b-2 border-slate-800 shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 rounded-lg bg-amber-400/20 text-amber-300">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">Manage Exam Tags & Categories</h3>
              <p className="text-[11px] text-slate-300 font-medium">
                Add, edit, or delete exam target tags (e.g. WBCS, WB Police, Clerkship).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action & Feedback Subheader */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 shrink-0 space-y-3">
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between font-medium">
              <div className="flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-red-500 hover:text-red-800"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {successMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between font-medium">
              <div className="flex items-center space-x-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0 stroke-[2.5]" />
                <span>{successMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setSuccessMsg(null)}
                className="text-emerald-500 hover:text-emerald-800"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search tags by name or slug..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs font-bold border-2 border-slate-300 rounded-xl bg-white text-slate-950 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 placeholder:text-slate-400"
              />
            </div>

            {/* Create Tag Button */}
            {!isCreating && (
              <button
                type="button"
                onClick={handleStartCreate}
                className="px-3.5 py-1.5 text-xs font-black bg-blue-700 hover:bg-blue-800 text-white rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>New Exam Tag</span>
              </button>
            )}
          </div>

          {/* New Tag Inline Form */}
          {isCreating && (
            <form
              onSubmit={handleCreateSubmit}
              className="p-3.5 bg-blue-50/60 rounded-xl border-2 border-blue-200 space-y-3 animate-in fade-in slide-in-from-top-2 duration-150"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-blue-950 uppercase tracking-wide flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-blue-700 stroke-[3]" />
                  Create New Exam Tag
                </span>
                <button
                  type="button"
                  onClick={handleCancelCreate}
                  className="text-slate-400 hover:text-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-black text-slate-900 block mb-1">
                    English Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. WB Food SI"
                    value={createNameEn}
                    onChange={(e) => {
                      setCreateNameEn(e.target.value);
                      if (!createSlug) {
                        setCreateSlug(
                          e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, "-")
                            .replace(/^-|-$/g, "")
                        );
                      }
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-bold border-2 border-slate-300 rounded-lg bg-white text-slate-950 focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-black text-slate-900 block mb-1 font-bengali">
                    Bengali Name (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="যেমন: ফুড এসআই"
                    value={createNameBn}
                    onChange={(e) => setCreateNameBn(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-bold border-2 border-slate-300 rounded-lg bg-white text-slate-950 font-bengali focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-black text-slate-900 block mb-1">
                    Slug (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="wb-food-si"
                    value={createSlug}
                    onChange={(e) => setCreateSlug(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-bold font-mono border-2 border-slate-300 rounded-lg bg-white text-slate-950 focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-1">
                <button
                  type="button"
                  onClick={handleCancelCreate}
                  className="px-3 py-1.5 text-xs font-black text-slate-700 hover:text-slate-950 bg-white border border-slate-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCreate || !createNameEn.trim()}
                  className="px-4 py-1.5 text-xs font-black bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg transition-colors flex items-center space-x-1 disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  {isSubmittingCreate ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  )}
                  <span>{isSubmittingCreate ? "Saving..." : "Save Tag"}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Tags List */}
        <div className="overflow-y-auto p-4 space-y-2 flex-1">
          {isLoading ? (
            <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
              <span>Loading exam tags...</span>
            </div>
          ) : filteredCategories.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 space-y-2">
              <Tag className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="font-semibold text-slate-700">
                {searchTerm ? `No exam tags match "${searchTerm}"` : "No exam tags found."}
              </p>
              {!isCreating && (
                <button
                  type="button"
                  onClick={handleStartCreate}
                  className="text-xs font-black text-blue-700 hover:underline"
                >
                  + Create your first exam tag
                </button>
              )}
            </div>
          ) : (
            filteredCategories.map((cat) => {
              const isEditingThis = editingId === cat.id;

              if (isEditingThis) {
                return (
                  <div
                    key={cat.id}
                    className="p-3.5 bg-amber-50/70 border-2 border-amber-300 rounded-xl space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-amber-950 uppercase tracking-wide flex items-center gap-1.5">
                        <Edit2 className="w-3.5 h-3.5 text-amber-700" />
                        Edit Tag: {cat.name_en}
                      </span>
                      <button
                        type="button"
                        onClick={handleCancelEdit}
                        className="text-slate-400 hover:text-slate-700 text-xs font-bold"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="text-[11px] font-black text-slate-900 block mb-1">
                          English Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={editNameEn}
                          onChange={(e) => setEditNameEn(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-bold border-2 border-slate-300 rounded-lg bg-white text-slate-950 focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-black text-slate-900 block mb-1 font-bengali">
                          Bengali Name (Optional)
                        </label>
                        <input
                          type="text"
                          value={editNameBn}
                          onChange={(e) => setEditNameBn(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-bold border-2 border-slate-300 rounded-lg bg-white text-slate-950 font-bengali focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-black text-slate-900 block mb-1">
                          Slug
                        </label>
                        <input
                          type="text"
                          value={editSlug}
                          onChange={(e) => setEditSlug(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-bold font-mono border-2 border-slate-300 rounded-lg bg-white text-slate-950 focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-end space-x-2 pt-1">
                      <button
                        type="button"
                        onClick={handleCancelEdit}
                        className="px-3 py-1.5 text-xs font-black text-slate-700 hover:text-slate-950 bg-white border border-slate-300 rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isSubmittingEdit || !editNameEn.trim()}
                        onClick={() => handleEditSubmit(cat)}
                        className="px-4 py-1.5 text-xs font-black bg-amber-600 hover:bg-amber-700 text-white rounded-lg transition-colors flex items-center space-x-1 disabled:opacity-50 cursor-pointer shadow-xs"
                      >
                        {isSubmittingEdit ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        )}
                        <span>{isSubmittingEdit ? "Updating..." : "Update Tag"}</span>
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={cat.id}
                  className="p-3 bg-white border-2 border-slate-200 hover:border-slate-300 rounded-xl flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center space-x-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-600">
                      <Tag className="w-4 h-4" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center space-x-2 flex-wrap">
                        <span className="text-xs font-black text-slate-950 truncate">
                          {cat.name_en}
                        </span>
                        {cat.name_bn && (
                          <span className="text-xs font-bold text-slate-600 font-bengali">
                            ({cat.name_bn})
                          </span>
                        )}
                      </div>
                      <div className="flex items-center space-x-2 text-[11px] text-slate-400 font-mono">
                        <span>slug: {cat.slug}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(cat)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-700 hover:bg-blue-50 hover:border-blue-300 transition-colors cursor-pointer"
                      title={`Edit ${cat.name_en}`}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === cat.id}
                      onClick={() => handleDelete(cat)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-rose-700 hover:bg-rose-50 hover:border-rose-300 transition-colors cursor-pointer disabled:opacity-50"
                      title={`Delete ${cat.name_en}`}
                    >
                      {deletingId === cat.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-100 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 shrink-0">
          <div className="flex items-center space-x-1.5">
            <HelpCircle className="w-4 h-4 text-slate-400" />
            <span>Tags link mock tests to exams on the student portal.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-black text-slate-700 hover:text-slate-950 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
