import { useEffect } from 'react';
import { create } from 'zustand';

interface ToastState {
  message: string | null;
  /** Bumped on every show so the same message twice still restarts the timer. */
  key: number;
  show: (message: string) => void;
  hide: () => void;
}

const useToastStore = create<ToastState>((set) => ({
  message: null,
  key: 0,
  show: (message) => set((s) => ({ message, key: s.key + 1 })),
  hide: () => set({ message: null }),
}));

/** Show a short confirmation, e.g. toast('Summary copied'). Callable from anywhere. */
export const toast = (message: string) => useToastStore.getState().show(message);

export function Toaster() {
  const { message, key, hide } = useToastStore();

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(hide, 2600);
    return () => clearTimeout(t);
  }, [message, key, hide]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[max(4.5rem,calc(env(safe-area-inset-top)+4rem))] z-[60] flex justify-center px-4"
    >
      {message && (
        <div
          key={key}
          className="animate-sheet rounded-2xl border border-line bg-surface-2 px-4 py-2.5 text-sm font-medium text-ink shadow-xl"
        >
          {message}
        </div>
      )}
    </div>
  );
}
