import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

const Ctx = createContext<(msg: string, ms?: number) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number>(0);
  const show = useCallback((m: string, ms = 2500) => {
    setMsg(m); clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), ms);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      {msg && (
        <div role="status" className="fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-lg bg-black/85 px-4 py-2 text-sm shadow-lg">
          {msg}
        </div>
      )}
    </Ctx.Provider>
  );
}
