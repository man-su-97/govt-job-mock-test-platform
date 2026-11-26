"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  Search,
  Check,
  ChevronDown,
  Plus,
  Tag,
  X,
  Layers,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { TopicItem } from "@/types";
import { toast } from "@/components/ui/Toast";

// Standard fallback topics to guarantee rich initial choices per subject
const DEFAULT_TOPICS_BY_SUBJECT: Record<string, string[]> = {
  Math: [
    "Compound Interest",
    "Simple Interest",
    "Percentage",
    "Profit & Loss",
    "Time & Work",
    "Ratio & Proportion",
    "Number System",
    "Time, Speed & Distance",
    "Simplification",
  ],
  English: [
    "Vocabulary",
    "Grammar & Sentence Structure",
    "Idioms & Phrases",
    "Synonyms & Antonyms",
    "Sentence Correction",
    "One Word Substitution",
    "Reading Comprehension",
  ],
  Reasoning: [
    "Coding-Decoding",
    "Blood Relations",
    "Number & Letter Series",
    "Direction Sense",
    "Analogy & Classification",
    "Syllogism",
    "Seating Arrangement",
  ],
  GK: [
    "Indian History",
    "Indian Polity & Constitution",
    "Geography of West Bengal",
    "Indian Economy",
    "General Science",
    "Current Affairs & Static GK",
  ],
};

export interface TopicSelectProps {
  value: string;
  subject: string;
  onChange: (value: string) => void;
  onOpenManageTopics?: () => void;
  className?: string;
}

export const TopicSelect: React.FC<TopicSelectProps> = ({
  value,
  subject,
  onChange,
  onOpenManageTopics,
  className = "",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Load topics whenever subject changes or dropdown opens
  const loadTopics = async () => {
    setIsLoading(true);
    try {
      const data = await apiClient.getAdminTopics(subject);
      const defaults = DEFAULT_TOPICS_BY_SUBJECT[subject] || DEFAULT_TOPICS_BY_SUBJECT["Math"];

      const serverNames = new Set((data || []).map((t) => t.name_en.toLowerCase()));
      const merged: TopicItem[] = [...(data || [])];

      for (const d of defaults) {
        if (!serverNames.has(d.toLowerCase())) {
          merged.push({
            slug: d.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
            name_en: d,
            subject: subject,
            exam_count: 0,
          });
        }
      }

      setTopics(merged);
    } catch {
      const defaults = DEFAULT_TOPICS_BY_SUBJECT[subject] || DEFAULT_TOPICS_BY_SUBJECT["Math"];
      setTopics(
        defaults.map((d) => ({
          slug: d.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          name_en: d,
          subject: subject,
          exam_count: 0,
        }))
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadTopics();
  }, [subject]);

  // Close on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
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

  // Focus search input when dropdown opens
  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen]);

  // Filtered topics
  const filteredTopics = useMemo(() => {
    const query = searchTerm.toLowerCase().trim();
    if (!query) return topics;
    return topics.filter(
      (t) =>
        t.name_en.toLowerCase().includes(query) ||
        (t.name_bn && t.name_bn.toLowerCase().includes(query))
    );
  }, [topics, searchTerm]);

  // Check if current search matches an existing topic exactly
  const exactMatch = useMemo(() => {
    const query = searchTerm.toLowerCase().trim();
    if (!query) return true;
    return topics.some((t) => t.name_en.toLowerCase() === query);
  }, [topics, searchTerm]);

  // Quick create and select a new topic
  const handleCreateTopic = async (topicName: string) => {
    const cleanName = topicName.trim();
    if (!cleanName) return;

    setIsCreating(true);
    try {
      const created = await apiClient.createAdminTopic({
        name_en: cleanName,
        subject: subject,
      });

      setTopics((prev) => {
        if (prev.some((t) => t.name_en.toLowerCase() === cleanName.toLowerCase())) {
          return prev;
        }
        return [created, ...prev];
      });

      onChange(cleanName);
      setSearchTerm("");
      setIsOpen(false);
      toast.success(`Topic "${cleanName}" created and assigned!`);
    } catch (err: any) {
      // Even if offline or network error, assign locally so the admin is never blocked
      setTopics((prev) => [
        {
          slug: cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          name_en: cleanName,
          subject: subject,
          exam_count: 0,
        },
        ...prev,
      ]);
      onChange(cleanName);
      setSearchTerm("");
      setIsOpen(false);
      toast.success(`Topic "${cleanName}" assigned locally.`);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="flex items-center justify-between mb-1">
        <label className="text-xs font-black text-slate-950 uppercase tracking-wide block">
          Chapter / Topic Name
        </label>
        {onOpenManageTopics && (
          <button
            type="button"
            onClick={onOpenManageTopics}
            className="text-[11px] font-semibold text-brand-primary hover:underline flex items-center gap-1 cursor-pointer"
          >
            <Layers className="w-3 h-3" />
            <span>Manage All Topics</span>
          </button>
        )}
      </div>

      {/* Main Trigger & Combobox Input */}
      <div className="relative flex items-center">
        <div className="absolute left-3 pointer-events-none text-slate-400">
          <Tag className="w-3.5 h-3.5 text-brand-primary" />
        </div>

        <input
          ref={searchInputRef}
          type="text"
          value={value}
          onFocus={() => {
            setSearchTerm(value);
            setIsOpen(true);
          }}
          onClick={() => {
            if (!isOpen) {
              setSearchTerm(value);
              setIsOpen(true);
            }
          }}
          onChange={(e) => {
            const val = e.target.value;
            onChange(val);
            setSearchTerm(val);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (searchTerm.trim() && !exactMatch) {
                handleCreateTopic(searchTerm);
              } else if (filteredTopics.length > 0) {
                onChange(filteredTopics[0].name_en);
                setIsOpen(false);
              }
            } else if (e.key === "Escape") {
              setIsOpen(false);
            }
          }}
          placeholder="e.g. Compound Interest or Full Syllabus"
          className="w-full pl-9 pr-16 py-2 text-xs font-bold border-2 border-slate-300 rounded-lg bg-white text-slate-950 placeholder:text-slate-400 placeholder:font-normal focus:border-blue-600 focus:ring-1 focus:ring-blue-600 transition-colors shadow-2xs"
        />

        <div className="absolute right-2 flex items-center gap-1">
          {value && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
                setSearchTerm("");
              }}
              aria-label="Clear topic"
              className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!isOpen) setSearchTerm(value);
              setIsOpen(!isOpen);
            }}
            aria-label="Toggle topic dropdown"
            className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                isOpen ? "rotate-180 text-blue-600" : ""
              }`}
            />
          </button>
        </div>
      </div>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white border-2 border-slate-300 rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          {/* Quick Create Action if search term doesn't exactly match */}
          {searchTerm.trim().length > 0 && !exactMatch && (
            <div className="p-2 bg-emerald-50/80 border-b border-emerald-100">
              <button
                type="button"
                disabled={isCreating}
                onClick={() => handleCreateTopic(searchTerm)}
                className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create &amp; use &quot;{searchTerm.trim()}&quot;</span>
              </button>
            </div>
          )}

          {/* Topics List */}
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 p-1">
            {filteredTopics.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400">
                No matching topics found for &quot;{searchTerm}&quot;.
              </div>
            ) : (
              filteredTopics.map((topic) => {
                const isSelected = value.toLowerCase() === topic.name_en.toLowerCase();
                return (
                  <button
                    key={topic.slug || topic.name_en}
                    type="button"
                    onClick={() => {
                      onChange(topic.name_en);
                      setIsOpen(false);
                      setSearchTerm("");
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? "bg-brand-primary text-white font-bold"
                        : "hover:bg-slate-50 text-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Tag
                        className={`w-3.5 h-3.5 ${
                          isSelected ? "text-white" : "text-brand-primary"
                        }`}
                      />
                      <span>{topic.name_en}</span>
                      {topic.name_bn && topic.name_bn !== topic.name_en && (
                        <span
                          className={`font-bengali text-[11px] ${
                            isSelected ? "text-white/80" : "text-slate-400"
                          }`}
                        >
                          ({topic.name_bn})
                        </span>
                      )}
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-white" />}
                  </button>
                );
              })
            )}
          </div>

          {/* Bottom Toolbar */}
          {onOpenManageTopics && (
            <div className="p-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px]">
              <span className="text-slate-500 font-medium">Subject: {subject}</span>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onOpenManageTopics();
                }}
                className="text-brand-primary hover:underline font-bold flex items-center gap-1 cursor-pointer"
              >
                <span>Manage Topics Library</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
