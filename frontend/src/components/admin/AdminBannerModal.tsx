"use client";

import React, { useState } from "react";
import { X, Megaphone, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { getApiBaseUrl } from "@/lib/api-client";
import { toast } from "@/components/ui/Toast";

export interface AdminBanner {
  id: string;
  title: string;
  message_en: string;
  message_bn?: string | null;
  coupon_code?: string | null;
  banner_type: string;
  cta_text_en: string;
  cta_text_bn?: string | null;
  cta_link: string;
  page_target: string;
  theme_style: string;
  starts_at: string;
  ends_at: string;
  priority: number;
  is_active: boolean;
}

interface AdminBannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBannerCreated: (newBanner: AdminBanner) => void;
}

export const AdminBannerModal: React.FC<AdminBannerModalProps> = ({
  isOpen,
  onClose,
  onBannerCreated,
}) => {
  const [title, setTitle] = useState("");
  const [messageEn, setMessageEn] = useState("");
  const [messageBn, setMessageBn] = useState("");
  const [bannerType, setBannerType] = useState("ANNOUNCEMENT");
  const [ctaTextEn, setCtaTextEn] = useState("Explore Mocks");
  const [ctaLink, setCtaLink] = useState("/exams");
  const [pageTarget, setPageTarget] = useState("ALL");
  const [themeStyle, setThemeStyle] = useState("AMBER_FIRE");
  const [validDays, setValidDays] = useState("30");
  const [priority, setPriority] = useState("0");
  const [couponCode, setCouponCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanTitle = title.trim();
    const cleanMsg = messageEn.trim();
    if (!cleanTitle || !cleanMsg) {
      const msg = "Please enter both a title and English announcement message.";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    const now = new Date();
    const days = parseInt(validDays, 10) || 30;
    const endsAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    const payload = {
      title: cleanTitle,
      message_en: cleanMsg,
      message_bn: messageBn.trim() || null,
      banner_type: bannerType,
      cta_text_en: ctaTextEn.trim() || "Explore Now",
      cta_link: ctaLink.trim().startsWith("/") ? ctaLink.trim() : `/${ctaLink.trim()}`,
      page_target: pageTarget,
      theme_style: themeStyle,
      starts_at: now.toISOString(),
      ends_at: endsAt.toISOString(),
      priority: parseInt(priority, 10) || 0,
      coupon_code: couponCode.trim() ? couponCode.trim().toUpperCase() : null,
      is_active: true,
    };

    setIsSubmitting(true);
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
      const res = await fetch(`${getApiBaseUrl()}/admin/promotions/banners`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({ detail: "Failed to create banner" }));
        throw new Error(data.detail || `Server error (${res.status})`);
      }

      const created: AdminBanner = await res.json();
      toast.success(`Announcement banner "${created.title}" published successfully!`);
      onBannerCreated(created);
      onClose();
    } catch (err: any) {
      const msg = err.message || "Failed to create promotional banner.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-900 text-white">
          <div className="flex items-center space-x-2.5">
            <Megaphone className="w-5 h-5 text-amber-400" />
            <h3 className="text-base font-bold text-white">Create Announcement Banner</h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-medium">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Banner Title <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. WBCS 2026 Prelims Mega Test"
                className="w-full text-xs font-semibold p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Banner Category / Type
              </label>
              <select
                value={bannerType}
                onChange={(e) => setBannerType(e.target.value)}
                className="w-full text-xs font-semibold p-2.5 rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                <option value="ANNOUNCEMENT">ANNOUNCEMENT (General Notice)</option>
                <option value="FLASH_SALE">FLASH_SALE (Urgent Offer)</option>
                <option value="DISCOUNT_OFFER">DISCOUNT_OFFER (Price Drop)</option>
                <option value="EXAM_ALERT">EXAM_ALERT (Notification)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              English Message <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={messageEn}
              onChange={(e) => setMessageEn(e.target.value)}
              placeholder="e.g. 25 Free Tests Provisioned! Take official TCS-iON pattern mocks now."
              className="w-full text-xs font-medium p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Bengali Message (ঐচ্ছিক বাংলা বার্তা)
            </label>
            <input
              type="text"
              value={messageBn}
              onChange={(e) => setMessageBn(e.target.value)}
              placeholder="e.g. ২৫টি ফ্রি মক টেস্ট আনলক হয়েছে! এখনই অংশ নিন।"
              className="w-full text-xs font-bengali p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Call-to-Action (CTA) Label
              </label>
              <input
                type="text"
                required
                value={ctaTextEn}
                onChange={(e) => setCtaTextEn(e.target.value)}
                placeholder="e.g. Take Test Now"
                className="w-full text-xs font-semibold p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Internal CTA Link Path
              </label>
              <input
                type="text"
                required
                value={ctaLink}
                onChange={(e) => setCtaLink(e.target.value)}
                placeholder="e.g. /exams or /pricing"
                className="w-full text-xs font-mono p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Page Target
              </label>
              <select
                value={pageTarget}
                onChange={(e) => setPageTarget(e.target.value)}
                className="w-full text-xs font-semibold p-2.5 rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                <option value="ALL">ALL (Entire Site)</option>
                <option value="DASHBOARD">DASHBOARD (/dashboard)</option>
                <option value="EXAM_CATALOG">EXAM_CATALOG (/exams)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Theme Style
              </label>
              <select
                value={themeStyle}
                onChange={(e) => setThemeStyle(e.target.value)}
                className="w-full text-xs font-semibold p-2.5 rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                <option value="AMBER_FIRE">AMBER_FIRE (Golden Orange)</option>
                <option value="ROYAL_BLUE">ROYAL_BLUE (Indigo/Blue)</option>
                <option value="EMERALD_GREEN">EMERALD_GREEN (Success)</option>
                <option value="SUNSET_ORANGE">SUNSET_ORANGE (Vibrant)</option>
                <option value="PURPLE_HAZE">PURPLE_HAZE (Deep Violet)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Duration (Days)
              </label>
              <input
                type="number"
                min="1"
                max="365"
                value={validDays}
                onChange={(e) => setValidDays(e.target.value)}
                className="w-full text-xs font-semibold p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Linked Promo Coupon (Optional)
              </label>
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="e.g. WELCOME25"
                className="w-full text-xs font-mono uppercase p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Priority Ranking
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full text-xs font-semibold p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-end space-x-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
              className="text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white flex items-center space-x-1"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              <span>Publish Banner</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
