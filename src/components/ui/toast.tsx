'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';
import { Check, Info, AlertCircle, X } from 'lucide-react';

type ToastType = 'success' | 'info' | 'error';

type Toast = {
  id: string;
  message: string;
  type?: ToastType;
};

type ToastContextType = {
  toast: (message: string, type?: ToastType) => void;
};

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((message: string, type: ToastType = 'success') => {
    const id = Math.random().toString(36).slice(2, 9);
    setToasts(prev => [...prev.slice(-3), { id, message, type }]);

    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 2400);
  }, []);

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      {/* Minimal Toast Container */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none max-w-sm w-full px-3">
        {toasts.map(t => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center justify-between gap-2.5 px-3 py-2 rounded-md bg-[#111114] border border-white/[0.12] shadow-2xl text-xs font-mono text-zinc-200 animate-fade-in"
          >
            <div className="flex items-center gap-2 min-w-0">
              {t.type === 'success' && <Check size={13} className="text-emerald-400 shrink-0" />}
              {t.type === 'error' && <AlertCircle size={13} className="text-red-400 shrink-0" />}
              {t.type === 'info' && <Info size={13} className="text-blue-400 shrink-0" />}
              <span className="truncate">{t.message}</span>
            </div>
            <button
              onClick={() => removeToast(t.id)}
              className="text-zinc-500 hover:text-zinc-300 p-0.5 rounded cursor-pointer shrink-0"
            >
              <X size={12} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
