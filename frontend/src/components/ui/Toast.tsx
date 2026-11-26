"use client";

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  ReactNode,
} from "react";
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  X,
} from "lucide-react";

export type ToastType = "success" | "error" | "info" | "warning";

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
  duration?: number;
}

type ToastListener = (toast: ToastItem) => void;
type DismissListener = (id: string) => void;

let globalAddToast: ToastListener | null = null;
let globalDismissToast: DismissListener | null = null;

/**
 * Direct callable toast dispatcher:
 * Works everywhere including inside callbacks, async thunks, and event handlers.
 */
export const toast = {
  success: (title: string, description?: string, duration = 4500): string => {
    const id = "toast_" + Math.random().toString(36).substring(2, 9);
    globalAddToast?.({ id, type: "success", title, description, duration });
    return id;
  },
  error: (title: string, description?: string, duration = 5000): string => {
    const id = "toast_" + Math.random().toString(36).substring(2, 9);
    globalAddToast?.({ id, type: "error", title, description, duration });
    return id;
  },
  warning: (title: string, description?: string, duration = 4500): string => {
    const id = "toast_" + Math.random().toString(36).substring(2, 9);
    globalAddToast?.({ id, type: "warning", title, description, duration });
    return id;
  },
  info: (title: string, description?: string, duration = 4500): string => {
    const id = "toast_" + Math.random().toString(36).substring(2, 9);
    globalAddToast?.({ id, type: "info", title, description, duration });
    return id;
  },
  dismiss: (id: string): void => {
    globalDismissToast?.(id);
  },
};

interface ToastContextValue {
  toast: typeof toast;
  dismissToast: (id: string) => void;
  toasts: ToastItem[];
}

const ToastContext = createContext<ToastContextValue>({
  toast,
  dismissToast: () => {},
  toasts: [],
});

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (item: ToastItem) => {
      setToasts((prev) => {
        // Limit max concurrent toasts to 5 to prevent screen clutter
        const next = [...prev, item];
        if (next.length > 5) {
          return next.slice(next.length - 5);
        }
        return next;
      });

      const autoDismissDuration = item.duration ?? 4500;
      if (autoDismissDuration > 0) {
        setTimeout(() => {
          dismissToast(item.id);
        }, autoDismissDuration);
      }
    },
    [dismissToast]
  );

  useEffect(() => {
    globalAddToast = addToast;
    globalDismissToast = dismissToast;
    return () => {
      globalAddToast = null;
      globalDismissToast = null;
    };
  }, [addToast, dismissToast]);

  return (
    <ToastContext.Provider value={{ toast, dismissToast, toasts }}>
      {children}
      {/* High z-index container: top-center on mobile (<768px) to avoid BottomNav collision, bottom-right on desktop (md+) */}
      <div
        role="region"
        aria-label="Notifications"
        aria-live="polite"
        className="fixed top-4 left-4 right-4 md:top-auto md:left-auto md:bottom-6 md:right-6 z-[9999] flex flex-col gap-2.5 items-center md:items-end w-auto md:w-96 pointer-events-none"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            role="status"
            className={`pointer-events-auto w-full flex items-start justify-between gap-3 p-3.5 rounded-2xl border shadow-xl backdrop-blur-md transition-all duration-200 animate-in fade-in slide-in-from-top-3 md:slide-in-from-bottom-3 ${getToastStyle(
              item.type
            )}`}
          >
            <div className="flex items-start gap-3 flex-1 min-w-0">
              {getToastIcon(item.type)}
              <div className="flex-1 min-w-0">
                <p className="font-bold text-xs leading-snug break-words">
                  {item.title}
                </p>
                {item.description && (
                  <p className="text-[11px] opacity-90 mt-0.5 leading-normal break-words">
                    {item.description}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded-lg opacity-60 hover:opacity-100 hover:bg-black/5 transition-opacity shrink-0 -mr-1 -mt-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function getToastIcon(type: ToastType) {
  switch (type) {
    case "success":
      return (
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
      );
    case "error":
      return <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />;
    case "warning":
      return (
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
      );
    case "info":
    default:
      return <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />;
  }
}

function getToastStyle(type: ToastType): string {
  switch (type) {
    case "success":
      return "bg-emerald-50/95 border-emerald-300 text-emerald-950 shadow-emerald-500/10";
    case "error":
      return "bg-rose-50/95 border-rose-300 text-rose-950 shadow-rose-500/10";
    case "warning":
      return "bg-amber-50/95 border-amber-300 text-amber-950 shadow-amber-500/10";
    case "info":
    default:
      return "bg-indigo-50/95 border-indigo-300 text-indigo-950 shadow-indigo-500/10";
  }
}
