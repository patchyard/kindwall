import { CircleAlert, CircleCheck } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { cls } from "./controls";

interface Toast {
  id: number;
  tone: "ok" | "error";
  text: string;
}

interface Toaster {
  ok: (text: string) => void;
  error: (text: string) => void;
}

const ToastContext = createContext<Toaster>({ ok: () => {}, error: () => {} });

let nextId = 1;

/** Short confirmations ("Saved.") and failures, announced politely to screen readers. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((tone: Toast["tone"], text: string) => {
    const id = nextId++;
    setToasts((all) => [...all.slice(-3), { id, tone, text }]);
    window.setTimeout(() => setToasts((all) => all.filter((t) => t.id !== id)), 4200);
  }, []);
  const api = useMemo<Toaster>(
    () => ({ ok: (text) => push("ok", text), error: (text) => push("error", text) }),
    [push],
  );
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="k-toasts" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <div key={t.id} className={cls("k-toast", `k-toast--${t.tone}`)}>
            {t.tone === "ok" ? (
              <CircleCheck aria-hidden="true" />
            ) : (
              <CircleAlert aria-hidden="true" />
            )}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): Toaster {
  return useContext(ToastContext);
}
