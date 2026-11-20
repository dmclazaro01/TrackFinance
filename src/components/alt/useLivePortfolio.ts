"use client";

import { useCallback, useEffect, useState } from "react";
import type { PortfolioSnapshot } from "@/lib/portfolio";

/** Estado en vivo del panel: parte del snapshot del servidor, lo vuelve a pedir
 *  cada 30 s (una sola petición, la base admite pocas conexiones) y expone la
 *  frescura como «ahora mismo / hace 12 s / hace 3 min». En una vista previa no
 *  pide nada. */
export function useLivePortfolio(initial: PortfolioSnapshot, enabled: boolean) {
  const [data, setData] = useState<PortfolioSnapshot>(initial);
  const [refreshing, setRefreshing] = useState(false);
  // null en el primer render: SSR y cliente coinciden; el reloj real llega en el efecto.
  const [now, setNow] = useState<number | null>(null);

  // Resincroniza cuando el servidor revalida tras una mutación (patrón de React
  // para derivar estado de props sin un efecto).
  const [seen, setSeen] = useState(initial);
  if (initial !== seen) {
    setSeen(initial);
    setData(initial);
  }

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 10_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setRefreshing(true);
    try {
      const res = await fetch("/api/portfolio/live", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } catch {
      /* fallo transitorio: se conserva lo último bueno */
    } finally {
      setRefreshing(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(refresh, 30_000);
    return () => clearInterval(id);
  }, [enabled, refresh]);

  const updatedMs = new Date(data.updatedAt).getTime();
  const secondsAgo = Math.max(0, Math.round(((now ?? updatedMs) - updatedMs) / 1000));
  const age =
    secondsAgo < 10
      ? "ahora mismo"
      : secondsAgo < 60
        ? `hace ${secondsAgo} s`
        : `hace ${Math.floor(secondsAgo / 60)} min`;

  return { data, refreshing, refresh, age };
}
