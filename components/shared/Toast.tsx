"use client";

import { useEffect } from "react";
import { Check, X } from "lucide-react";

export function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onClose, 2800);
    return () => window.clearTimeout(timer);
  }, [message, onClose]);

  if (!message) return null;

  return (
    <div role="status" aria-live="polite" className="panel animate-rise fixed bottom-20 right-4 z-[70] flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded px-4 py-3 text-sm shadow-xl lg:bottom-5">
      <Check size={16} className="shrink-0 positive" />
      <span>{message}</span>
      <button type="button" aria-label="Dismiss notification" onClick={onClose} className="ml-2 grid size-6 shrink-0 place-items-center rounded muted hover:bg-[var(--elevated)]"><X size={14} /></button>
    </div>
  );
}
