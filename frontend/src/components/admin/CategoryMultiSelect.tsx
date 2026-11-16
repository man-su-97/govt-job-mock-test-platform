"use client";

import React, { useState, useRef, useEffect } from "react";
import { Plus, X, Check, Search, ChevronDown, Layers, Edit2, Trash2 } from "lucide-react";

export interface CategoryOption {
  id?: string;
  slug: string;
  name_en: string;
  name_bn?: string | null;
}

export interface CategoryMultiSelectProps {
  categories: CategoryOption[];
  selectedSlugs: string[];
  onChange: (selectedSlugs: string[]) => void;
  onOpenNewCategory: () => void;
  onEditCategory?: (category: CategoryOption) => void;
  onDeleteCategory?: (category: CategoryOption) => void;
  className?: string;
}

export const CategoryMultiSelect: React.FC<CategoryMultiSelectProps> = ({
  categories,
  selectedSlugs,
  onChange,
  onOpenNewCategory,
  onEditCategory,
  onDeleteCategory,
  className = "",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [isOpen]);

  // Focus search input on open
  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen]);

  const toggleSlug = (slug: string) => {
    if (selectedSlugs.includes(slug)) {
      if (selectedSlugs.length === 1) {
        // Keep at least 1 category selected or allow removal
        onChange([]);
      } else {
        onChange(selectedSlugs.filter((s) => s !== slug));
      }
    } else {
      onChange([...selectedSlugs, slug]);
    }
  };

  const removeSlug = (slug: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(selectedSlugs.filter((s) => s !== slug));
  };

  const clearAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange([]);
  };

  // Helper to format category display string cleanly
  const formatLabel = (cat: CategoryOption) => {
    if (cat.name_bn && cat.name_bn.trim().length > 0) {
      return `${cat.name_en} (${cat.name_bn.trim()})`;
    }
    return cat.name_en;
  };

  // Filtered categories for dropdown list
  const filteredCategories = categories.filter((c) => {
    const search = searchTerm.toLowerCase().trim();
    if (!search) return true;
    const matchEn = c.name_en.toLowerCase().includes(search);
    const matchBn = c.name_bn ? c.name_bn.toLowerCase().includes(search) : false;
    const matchSlug = c.slug.toLowerCase().includes(search);
    return matchEn || matchBn || matchSlug;
  });

  return (
    <div ref={containerRef} className={`relative space-y-1.5 ${className}`}>
      {/* Header Label & + New Category Action */}
      <div className="flex items-center justify-between">
        <label className="text-xs font-black text-slate-950 uppercase tracking-wide flex items-center gap-1.5">
          <span>Exam Categories</span>
          {selectedSlugs.length > 0 && (
            <span className="bg-blue-100 text-blue-900 px-1.5 py-0.5 rounded-full text-[10px] font-black">
              {selectedSlugs.length} selected
            </span>
          )}
        </label>
        <button
          type="button"
          onClick={onOpenNewCategory}
          className="text-[11px] font-black text-blue-700 hover:text-blue-900 flex items-center space-x-0.5 hover:underline"
        >
          <Plus className="w-3 h-3" />
          <span>New Category</span>
        </button>
      </div>

      {/* Main Multi-Select Box */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="min-h-[42px] w-full p-1.5 bg-white border-2 border-slate-300 rounded-lg cursor-pointer flex flex-wrap items-center gap-1.5 text-xs focus-within:border-blue-600 focus-within:ring-1 focus-within:ring-blue-600 transition-all select-none"
      >
        {selectedSlugs.length === 0 ? (
          <span className="text-slate-400 font-bold px-2 py-1 text-xs">
            Select one or more target exam categories...
          </span>
        ) : (
          selectedSlugs.map((slug) => {
            const cat = categories.find((c) => c.slug === slug) || {
              slug,
              name_en: slug.toUpperCase(),
              name_bn: null,
            };
            return (
              <span
                key={slug}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-950 text-xs font-bold shadow-2xs group"
              >
                <span>{formatLabel(cat)}</span>
                <button
                  type="button"
                  onClick={(e) => removeSlug(slug, e)}
                  className="p-0.5 rounded hover:bg-indigo-200 text-indigo-600 hover:text-indigo-950 transition-colors"
                  aria-label={`Remove ${cat.name_en}`}
                >
                  <X className="w-3 h-3 stroke-[2.5]" />
                </button>
              </span>
            );
          })
        )}

        <div className="ml-auto flex items-center gap-1 pr-1.5 text-slate-400">
          {selectedSlugs.length > 1 && (
            <button
              type="button"
              onClick={clearAll}
              className="text-[10px] font-bold text-slate-500 hover:text-rose-600 px-1 py-0.5 rounded hover:bg-slate-100 transition-colors"
            >
              Clear
            </button>
          )}
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${
              isOpen ? "rotate-180 text-blue-600" : ""
            }`}
          />
        </div>
      </div>

      {/* Dropdown Popover */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white border-2 border-slate-300 rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          {/* Search Field inside dropdown */}
          <div className="p-2 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter categories (e.g. WBCS, Police, Clerkship)..."
              className="w-full bg-transparent text-xs font-bold text-slate-900 placeholder-slate-400 outline-none"
              onClick={(e) => e.stopPropagation()}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSearchTerm("");
                }}
                className="text-slate-400 hover:text-slate-600 p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Options List */}
          <div className="max-h-60 overflow-y-auto p-1 space-y-0.5">
            {filteredCategories.length === 0 ? (
              <div className="py-4 px-3 text-center text-xs text-slate-500">
                <p className="font-semibold">No category matches &ldquo;{searchTerm}&rdquo;</p>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenNewCategory();
                  }}
                  className="mt-2 text-xs font-black text-blue-700 hover:underline flex items-center justify-center gap-1 mx-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create &ldquo;{searchTerm}&rdquo; as new category</span>
                </button>
              </div>
            ) : (
              filteredCategories.map((cat) => {
                const isSelected = selectedSlugs.includes(cat.slug);
                return (
                  <div
                    key={cat.slug}
                    className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-bold flex items-center justify-between transition-colors group/item ${
                      isSelected
                        ? "bg-blue-50 text-blue-950 font-black"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <div
                      onClick={() => toggleSlug(cat.slug)}
                      className="flex items-center gap-2 truncate flex-1 cursor-pointer py-0.5"
                    >
                      <div
                        className={`w-4 h-4 rounded border flex items-center justify-center transition-colors shrink-0 ${
                          isSelected
                            ? "bg-blue-600 border-blue-600 text-white"
                            : "border-slate-300 bg-white"
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <span className="truncate">{formatLabel(cat)}</span>
                      <span className="text-[10px] text-slate-400 font-mono shrink-0 ml-1">
                        {cat.slug}
                      </span>
                    </div>

                    <div className="flex items-center space-x-1 shrink-0 ml-2">
                      {onEditCategory && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditCategory(cat);
                          }}
                          className="p-1 rounded text-slate-400 hover:text-blue-700 hover:bg-blue-100/70 transition-colors cursor-pointer"
                          title={`Edit ${cat.name_en}`}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onDeleteCategory && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteCategory(cat);
                          }}
                          className="p-1 rounded text-slate-400 hover:text-rose-700 hover:bg-rose-100/70 transition-colors cursor-pointer"
                          title={`Delete ${cat.name_en}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer with Quick Action */}
          <div className="p-2 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
            <span className="text-[10px] text-slate-500 font-medium">
              Click to toggle selection
            </span>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenNewCategory();
              }}
              className="text-[11px] font-black text-blue-700 hover:underline flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>+ New Category</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default CategoryMultiSelect;
