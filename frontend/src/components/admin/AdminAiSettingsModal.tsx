"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Sparkles,
  Cpu,
  Key,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  Server,
  Zap,
  Globe,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { getApiBaseUrl } from "@/lib/api-client";
import { toast } from "@/components/ui/Toast";

interface AdminAiSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

interface AiSettingsData {
  provider: "openai" | "gemini" | "openrouter";
  model_name: string;
  custom_base_url: string | null;
  has_api_key: boolean;
  masked_api_key: string | null;
  is_fallback_from_env: boolean;
  base_url: string;
}

const PRESET_MODELS: Record<string, { model: string; label: string; badge?: string }[]> = {
  openai: [
    { model: "gpt-4o-mini", label: "GPT-4o Mini", badge: "Default & Cost-Effective" },
    { model: "gpt-4o", label: "GPT-4o", badge: "High Accuracy" },
    { model: "o3-mini", label: "o3-mini", badge: "Deep Reasoning" },
  ],
  gemini: [
    { model: "gemini-2.5-flash", label: "Gemini 2.5 Flash", badge: "Fastest Multimodal" },
    { model: "gemini-1.5-flash", label: "Gemini 1.5 Flash", badge: "High Speed" },
    { model: "gemini-1.5-pro", label: "Gemini 1.5 Pro", badge: "Complex Reasoning" },
  ],
  openrouter: [
    { model: "meta-llama/llama-3.3-70b-instruct", label: "Llama 3.3 70B", badge: "Open Weights" },
    { model: "anthropic/claude-3.5-haiku", label: "Claude 3.5 Haiku", badge: "Fast" },
    { model: "deepseek/deepseek-chat", label: "DeepSeek V3", badge: "Budget" },
  ],
};

export function AdminAiSettingsModal({ isOpen, onClose, onSaved }: AdminAiSettingsModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);

  // Form State
  const [provider, setProvider] = useState<"openai" | "gemini" | "openrouter">("openai");
  const [modelName, setModelName] = useState("gpt-4o-mini");
  const [newApiKey, setNewApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [customBaseUrl, setCustomBaseUrl] = useState("");
  const [showAdvancedUrl, setShowAdvancedUrl] = useState(false);

  // Existing Server Status
  const [serverSettings, setServerSettings] = useState<AiSettingsData | null>(null);

  // Feedback Banners
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message?: string;
    error?: string;
    latency_ms?: number;
  } | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const getAdminHeaders = () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  };

  // Load existing AI Settings on modal open
  useEffect(() => {
    if (!isOpen) {
      setTestResult(null);
      setStatusMsg(null);
      setNewApiKey("");
      return;
    }

    async function loadSettings() {
      setIsLoading(true);
      try {
        const res = await fetch(`${getApiBaseUrl()}/admin/ai-settings`, {
          headers: getAdminHeaders(),
        });
        if (res.ok) {
          const data: AiSettingsData = await res.json();
          setServerSettings(data);
          setProvider(data.provider || "openai");
          setModelName(data.model_name || "gpt-4o-mini");
          setCustomBaseUrl(data.custom_base_url || "");
          if (data.custom_base_url || data.provider === "openrouter") {
            setShowAdvancedUrl(true);
          }
        }
      } catch (err) {
        console.error("Failed to fetch AI settings:", err);
      } finally {
        setIsLoading(false);
      }
    }

    loadSettings();
  }, [isOpen]);

  // Handle Provider Switch
  const handleSelectProvider = (newProv: "openai" | "gemini" | "openrouter") => {
    setProvider(newProv);
    setTestResult(null);
    const presets = PRESET_MODELS[newProv];
    if (presets && presets.length > 0) {
      setModelName(presets[0].model);
    }
    if (newProv === "openrouter") {
      setShowAdvancedUrl(true);
      if (!customBaseUrl) {
        setCustomBaseUrl("https://openrouter.ai/api/v1");
      }
    }
  };

  // Run Connection Test
  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    setStatusMsg(null);

    try {
      const payload: Record<string, string | null> = {
        provider,
        model_name: modelName,
      };
      if (newApiKey.trim()) {
        payload.api_key = newApiKey.trim();
      }
      if (customBaseUrl.trim()) {
        payload.custom_base_url = customBaseUrl.trim();
      }

      const res = await fetch(`${getApiBaseUrl()}/admin/ai-settings/test`, {
        method: "POST",
        headers: getAdminHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.ok) {
        const msg = data.message || `Successfully connected in ${data.latency_ms}ms!`;
        setTestResult({
          ok: true,
          message: msg,
          latency_ms: data.latency_ms,
        });
        toast.success("AI connection verified!", msg);
      } else {
        const errMsg = data.error || "Connection test failed. Check API key and provider endpoint.";
        setTestResult({
          ok: false,
          error: errMsg,
          latency_ms: data.latency_ms,
        });
        toast.error("AI connection failed", errMsg);
      }
    } catch (err: any) {
      const errMsg = err.message || "Network error while connecting to test endpoint.";
      setTestResult({
        ok: false,
        error: errMsg,
      });
      toast.error("AI connection error", errMsg);
    } finally {
      setIsTesting(false);
    }
  };

  // Save Settings to Backend
  const handleSaveSettings = async () => {
    setIsSaving(true);
    setStatusMsg(null);

    try {
      const payload: Record<string, string | null> = {
        provider,
        model_name: modelName,
        custom_base_url: customBaseUrl.trim() ? customBaseUrl.trim() : null,
      };

      // Only pass API key if non-empty
      if (newApiKey.trim()) {
        payload.api_key = newApiKey.trim();
      }

      const res = await fetch(`${getApiBaseUrl()}/admin/ai-settings`, {
        method: "PUT",
        headers: getAdminHeaders(),
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Failed to update settings" }));
        throw new Error(err.detail || "Server rejected AI settings update.");
      }

      const updated: AiSettingsData = await res.json();
      setServerSettings(updated);
      setNewApiKey("");
      const successMsg = `AI settings updated successfully! Active model: ${updated.provider.toUpperCase()} (${updated.model_name}).`;
      setStatusMsg({
        type: "success",
        text: successMsg,
      });
      toast.success(successMsg);
      if (onSaved) onSaved();
    } catch (err: any) {
      const errMsg = err.message || "Failed to save AI settings.";
      setStatusMsg({
        type: "error",
        text: errMsg,
      });
      toast.error(errMsg);
    } finally {
      setIsSaving(false);
    }
  };

  // Revert / Clear DB Key to fall back to .env
  const handleClearDbKey = async () => {
    if (!confirm("Revert to the environment variable (.env) fallback key?")) return;
    setIsSaving(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/ai-settings`, {
        method: "PUT",
        headers: getAdminHeaders(),
        body: JSON.stringify({ api_key: "__CLEAR__" }),
      });
      if (res.ok) {
        const updated: AiSettingsData = await res.json();
        setServerSettings(updated);
        const msg = "Database key removed. System now uses .env configuration fallback.";
        setStatusMsg({
          type: "success",
          text: msg,
        });
        toast.success(msg);
      }
    } catch (e: any) {
      const errMsg = e.message || "Failed to clear key.";
      setStatusMsg({ type: "error", text: errMsg });
      toast.error(errMsg);
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header Bar */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <Sparkles className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold tracking-tight">
                AI Provider &amp; Model Engine Settings
              </h2>
              <p className="text-[11px] text-slate-400">
                Configure models, API keys, and endpoints for PDF ingestion and bilingual generation.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs text-slate-700">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-3 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-brand-primary" />
              <p className="text-xs font-semibold">Loading current AI settings...</p>
            </div>
          ) : (
            <>
              {/* Notification Banner */}
              {statusMsg && (
                <div
                  className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                    statusMsg.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-red-50 border-red-200 text-red-800"
                  }`}
                >
                  <div className="flex items-center space-x-2">
                    {statusMsg.type === "success" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                    )}
                    <span>{statusMsg.text}</span>
                  </div>
                  <button onClick={() => setStatusMsg(null)} className="p-1 hover:bg-black/5 rounded">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* 1. Provider Selection */}
              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 block">
                  Select AI Provider
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* OpenAI */}
                  <button
                    type="button"
                    onClick={() => handleSelectProvider("openai")}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      provider === "openai"
                        ? "bg-indigo-50/70 border-indigo-600 shadow-xs ring-1 ring-indigo-600"
                        : "bg-white border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-slate-900 text-xs">OpenAI</span>
                      {provider === "openai" && (
                        <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500 mt-1">
                      GPT-4o Mini / GPT-4o
                    </span>
                  </button>

                  {/* Gemini */}
                  <button
                    type="button"
                    onClick={() => handleSelectProvider("gemini")}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      provider === "gemini"
                        ? "bg-teal-50/70 border-teal-600 shadow-xs ring-1 ring-teal-600"
                        : "bg-white border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-slate-900 text-xs">Google Gemini</span>
                      {provider === "gemini" && (
                        <CheckCircle2 className="w-4 h-4 text-teal-600" />
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500 mt-1">
                      2.5 Flash / 1.5 Pro
                    </span>
                  </button>

                  {/* OpenRouter / Custom */}
                  <button
                    type="button"
                    onClick={() => handleSelectProvider("openrouter")}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      provider === "openrouter"
                        ? "bg-violet-50/70 border-violet-600 shadow-xs ring-1 ring-violet-600"
                        : "bg-white border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-slate-900 text-xs">OpenRouter</span>
                      {provider === "openrouter" && (
                        <CheckCircle2 className="w-4 h-4 text-violet-600" />
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500 mt-1">
                      Custom / Any LLM
                    </span>
                  </button>
                </div>
              </div>

              {/* 2. Model Selection & Presets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    Model Identifier
                  </label>
                  <span className="text-[10px] text-slate-400">Click a preset or enter custom</span>
                </div>

                {/* Preset Pills */}
                {PRESET_MODELS[provider] && (
                  <div className="flex flex-wrap gap-1.5 pb-1">
                    {PRESET_MODELS[provider].map((p) => (
                      <button
                        key={p.model}
                        type="button"
                        onClick={() => setModelName(p.model)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          modelName === p.model
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="relative">
                  <input
                    type="text"
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    placeholder="e.g. gpt-4o-mini"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:outline-hidden focus:border-indigo-600"
                  />
                  <Cpu className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                </div>
              </div>

              {/* 3. API Key Management & Masked Status */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    API Key
                  </label>

                  {/* Current Active Key Badge */}
                  {serverSettings && (
                    <div>
                      {serverSettings.has_api_key ? (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {serverSettings.is_fallback_from_env
                              ? `✓ .env Fallback (${serverSettings.masked_api_key})`
                              : `✓ DB Key (${serverSettings.masked_api_key})`}
                          </span>
                          {!serverSettings.is_fallback_from_env && (
                            <button
                              type="button"
                              onClick={handleClearDbKey}
                              className="text-[10px] text-slate-400 hover:text-red-600 underline cursor-pointer"
                              title="Revert to .env file"
                            >
                              Revert
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                          ✕ No Key Configured
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="relative">
                  <input
                    type={showKey ? "text" : "password"}
                    value={newApiKey}
                    onChange={(e) => setNewApiKey(e.target.value)}
                    placeholder={
                      serverSettings?.has_api_key
                        ? "Enter new API key to replace current, or leave blank to keep"
                        : "Paste your API key here (sk-...)"
                    }
                    className="w-full pl-3.5 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:bg-white focus:outline-hidden focus:border-indigo-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey(!showKey)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5"
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[10px] text-slate-400">
                  Stored securely server-side. The raw key is never transmitted back to client browsers.
                </p>
              </div>

              {/* 4. Advanced: Custom Base URL / Proxy */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowAdvancedUrl(!showAdvancedUrl)}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 flex items-center space-x-1 cursor-pointer"
                >
                  <Server className="w-3.5 h-3.5" />
                  <span>
                    {showAdvancedUrl ? "Hide Endpoint URL Options" : "Custom Base URL / Proxy (Advanced)"}
                  </span>
                </button>

                {showAdvancedUrl && (
                  <div className="mt-2.5 p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <label className="text-[10px] font-black uppercase text-slate-500 block">
                      Custom OpenAI-Compatible Base URL
                    </label>
                    <input
                      type="text"
                      value={customBaseUrl}
                      onChange={(e) => setCustomBaseUrl(e.target.value)}
                      placeholder={
                        provider === "gemini"
                          ? "https://generativelanguage.googleapis.com/v1beta/openai"
                          : provider === "openrouter"
                          ? "https://openrouter.ai/api/v1"
                          : "https://api.openai.com/v1"
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-900 focus:outline-hidden focus:border-indigo-600"
                    />
                    <p className="text-[10px] text-slate-400">
                      Leave empty to use official {provider.toUpperCase()} endpoints. For OpenRouter, use{" "}
                      <code>https://openrouter.ai/api/v1</code>.
                    </p>
                  </div>
                )}
              </div>

              {/* 5. Connection Test Banner Result */}
              {testResult && (
                <div
                  className={`p-3.5 rounded-xl border text-xs flex items-start space-x-2.5 ${
                    testResult.ok
                      ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                      : "bg-rose-50 border-rose-300 text-rose-950"
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-extrabold flex items-center space-x-2">
                      <span>{testResult.ok ? "Connection Succeeded" : "Connection Failed"}</span>
                      {testResult.latency_ms !== undefined && testResult.latency_ms > 0 && (
                        <span className="text-[10px] font-mono px-1.5 py-0.2 bg-white/80 rounded border border-black/10">
                          {testResult.latency_ms}ms
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed break-words">
                      {testResult.ok ? testResult.message : testResult.error}
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between shrink-0">
          <Button
            type="button"
            variant="secondary"
            onClick={handleTestConnection}
            disabled={isTesting || isLoading}
            className="flex items-center space-x-1.5 text-xs font-bold"
          >
            {isTesting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Testing Connection...</span>
              </>
            ) : (
              <>
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span>Test AI Connection</span>
              </>
            )}
          </Button>

          <div className="flex items-center space-x-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSaving}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={handleSaveSettings}
              disabled={isSaving || isLoading}
              className="flex items-center space-x-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Save AI Settings</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
