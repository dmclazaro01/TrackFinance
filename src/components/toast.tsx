"use client";

import { useEffect, useRef, useState } from "react";

const EVENT = "tf:toast";

/** Avisa de algo ya hecho («Guardado», «Aportación registrada»). Lo pinta
 *  `ToastHost`, montado una sola vez en el layout. */
export function notify(message: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: message }));
}

/** Confirmación breve de que algo se guardó. Es un estado (`role="status"`),
 *  no roba el foco, y se retira sola a los 2,6 s. */
export function ToastHost() {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    function onToast(e: Event) {
      const message = (e as CustomEvent<string>).detail;
      if (!message) return;
      if (timer.current) clearTimeout(timer.current);
      setToast({ id: ++seq.current, message });
      timer.current = setTimeout(() => setToast(null), 2600);
    }
    window.addEventListener(EVENT, onToast);
    return () => {
      window.removeEventListener(EVENT, onToast);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  return (
    <div className="tf-toast-region" role="status" aria-live="polite">
      {toast && (
        <div key={toast.id} className="tf-toast">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path className="tf-toast-check" d="M4 12.5l5 5L20 6.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
