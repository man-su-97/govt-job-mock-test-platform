"use client";

import React, { useState } from "react";
import { X, Tag, Sparkles, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { getApiBaseUrl } from "@/lib/api-client";
import { toast } from "@/components/ui/Toast";

export interface AdminCoupon {
  id: string;
  code: string;
  description?: string | null;
  discount_type: "FREE_CREDITS" | "PERCENTAGE" | "FIXED_AMOUNT";
  discount_value: number | string;
  credit_bonus: number;
  min_order_amount: number | string;
  max_discount_amount?: number | string | null;
  usage_limit_total?: number | null;
  usage_limit_per_user: number;
  times_used: number;
  valid_from: string;
  valid_until: string;
  is_active: boolean;
}

interface AdminCouponModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCouponCreated: (coupon: AdminCoupon) => void;
}

export function AdminCouponModal({ isOpen, onClose, onCouponCreated }: AdminCouponModalProps) {
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<"FREE_CREDITS" | "PERCENTAGE" | "FIXED_AMOUNT">("FREE_CREDITS");
  const [creditBonus, setCreditBonus] = useState("10");
  const [discountValue, setDiscountValue] = useState("20");
  const [minOrderAmount, setMinOrderAmount] = useState("0");
  const [maxDiscountAmount, setMaxDiscountAmount] = useState("");
  const [usageLimitTotal, setUsageLimitTotal] = useState("");
  const [usageLimitPerUser, setUsageLimitPerUser] = useState("1");
  const [validDays, setValidDays] = useState("30");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      setErrorMsg("Please enter a valid coupon code (3-32 characters).");
      return;
    }

    const now = new Date();
    const days = parseInt(validDays, 10) || 30;
    const validUntil = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    const payload: Record<string, any> = {
      code: cleanCode,
      description: description.trim() || null,
      discount_type: discountType,
      discount_value: discountType === "FREE_CREDITS" ? "0.00" : discountValue,
      credit_bonus: discountType === "FREE_CREDITS" ? parseInt(creditBonus, 10) || 0 : 0,
      min_order_amount: minOrderAmount || "0.00",
      max_discount_amount:
        discountType === "PERCENTAGE" && maxDiscountAmount.trim() ? maxDiscountAmount.trim() : null,
      usage_limit_total: usageLimitTotal.trim() ? parseInt(usageLimitTotal, 10) : null,
      usage_limit_per_user: parseInt(usageLimitPerUser, 10) || 1,
      valid_from: now.toISOString(),
      valid_until: validUntil.toISOString(),
      is_active: true,
    };

    setIsSubmitting(true);
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
      const res = await fetch(`${getApiBaseUrl()}/admin/coupons`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({ detail: "Failed to create coupon" }));
        throw new Error(data.detail || `Server error (${res.status})`);
      }

      const createdCoupon: AdminCoupon = await res.json();
      onCouponCreated(createdCoupon);
      onClose();
    } catch (err: any) {
      const msg = err.message || "Failed to create coupon.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-900 text-white">
          <div className="flex items-center space-x-2.5">
            <Tag className="w-5 h-5 text-amber-400" />
            <h3 className="text-base font-bold text-white">Create New Promotional Coupon</h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors p-1 rounded-lg hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Code & Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Coupon Code <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. WBCS2026, FREE10"
                maxLength={32}
                required
                className="w-full px-3 py-2 text-xs font-mono font-bold tracking-wider uppercase border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-[10px] text-slate-400 mt-0.5">Uppercase letters, numbers, hyphens</p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Coupon Type</label>
              <select
                value={discountType}
                onChange={(e) =>
                  setDiscountType(e.target.value as "FREE_CREDITS" | "PERCENTAGE" | "FIXED_AMOUNT")
                }
                className="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
              >
                <option value="FREE_CREDITS">Free Mock Credits (Bonus)</option>
                <option value="PERCENTAGE">Percentage Discount (%)</option>
                <option value="FIXED_AMOUNT">Flat Discount (₹)</option>
              </select>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Description / Campaign</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. WBPSC Aspirants Telegram Launch Campaign"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Type-Specific Fields */}
          {discountType === "FREE_CREDITS" ? (
            <div className="bg-amber-50/70 border border-amber-200 p-3.5 rounded-xl space-y-2">
              <div className="flex items-center space-x-1.5 text-xs font-bold text-amber-900">
                <Sparkles className="w-4 h-4 text-amber-600" />
                <span>Credit Bonus Configuration</span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bonus Mock Credits Granted <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={creditBonus}
                  onChange={(e) => setCreditBonus(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold border border-amber-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500 bg-white"
                  required
                />
                <p className="text-[10px] text-amber-700 mt-1">
                  When a student redeems this code, their balance immediately increases by this number.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 p-3 rounded-xl">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {discountType === "PERCENTAGE" ? "Discount Percentage (%)" : "Flat Discount (₹)"}{" "}
                  <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  max={discountType === "PERCENTAGE" ? "100" : "10000"}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
                  required
                />
              </div>

              {discountType === "PERCENTAGE" && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Max Discount Cap (₹, optional)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={maxDiscountAmount}
                    onChange={(e) => setMaxDiscountAmount(e.target.value)}
                    placeholder="e.g. 100"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
                  />
                </div>
              )}
            </div>
          )}

          {/* Limits & Validity */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Total Cap</label>
              <input
                type="number"
                min="1"
                value={usageLimitTotal}
                onChange={(e) => setUsageLimitTotal(e.target.value)}
                placeholder="Unlimited"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-[10px] text-slate-400 mt-0.5">Leave blank for no limit</p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Per-User Limit</label>
              <input
                type="number"
                min="1"
                max="10"
                value={usageLimitPerUser}
                onChange={(e) => setUsageLimitPerUser(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                required
              />
              <p className="text-[10px] text-slate-400 mt-0.5">Usually 1 per aspirant</p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Validity (Days)</label>
              <input
                type="number"
                min="1"
                max="365"
                value={validDays}
                onChange={(e) => setValidDays(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                required
              />
              <p className="text-[10px] text-slate-400 mt-0.5">Days from today</p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSubmitting}
              className="bg-indigo-600 hover:bg-indigo-700 font-bold"
            >
              {isSubmitting ? "Creating..." : "Save & Activate Coupon"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
