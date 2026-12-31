'use client';

import {X} from 'lucide-react';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'warning' | 'error' | 'info';
}

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;

  const toneClass =
    toast.tone === 'success'
      ? 'bg-on-fresh-leaf-green-container text-white border-primary'
      : toast.tone === 'warning'
        ? 'bg-mango-amber-container text-on-mango-amber-container border-mango-amber'
        : toast.tone === 'error'
          ? 'bg-crisp-red-container text-on-crisp-red-container border-crisp-red'
          : 'bg-on-surface text-white border-on-surface';

  return (
    <div
      role="status"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md"
    >
      <div className={`rounded-2xl border px-4 py-3 shadow-xl flex items-center justify-between gap-3 ${toneClass}`}>
        <span className="text-sm font-semibold leading-snug">{toast.text}</span>
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={onDismiss}
          className="p-1 opacity-80 hover:opacity-100 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
