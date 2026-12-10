"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { fmtCurrency, fmtPct } from "@/lib/calc";
import { useThemeColors } from "@/components/dashboard/theme";

/** Respeta `prefers-reduced-motion`: sin él, Recharts anima el trazado al entrar. */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const m = window.matchMedia("(prefers-reduced-motion: reduce)");
      m.addEventListener("change", notify);
      return () => m.removeEventListener("change", notify);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

type Point = { date: string; value: number; cost?: number };
type Range = "1S" | "1M" | "1A";
type Mode = "rendimiento" | "historial";
type Metric = "netWorth" | "investments";

type Snapshot = {
  day: string;
  netWorth: number;
  investments: number;
  investmentCost: number;
};

const RANGE_DAYS: Record<Range, number> = { "1S": 7, "1M": 31, "1A": 366 };

const MODE_INFO: Record<Mode, { tab: string; title: string; help: string }> = {
  rendimiento: {
    tab: "Rendimiento",
    title: "Rendimiento de tu cartera actual",
    help: "Lo que habrían valido tus posiciones de hoy con los precios de cada día. Mide cómo lo hacen tus inversiones: no incluye compras, ventas ni aportaciones.",
  },
  historial: {
    tab: "Historial real",
    title: "Historial real",
    help: "Una foto diaria de tu patrimonio tal como era ese día: incluye aportaciones, DCA, ventas y tasaciones.",
  },
};

/** Descarga perezosa: cada serie se pide la primera vez que se muestra. Un
 *  fallo NO se confunde con "no hay datos": queda en `failed` para reintentar. */
function useSeries<T>(url: string, enabled: boolean, preset?: T[]) {
  const [data, setData] = useState<T[] | null>(preset ?? null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled || data || failed) return;
    let alive = true;
    fetch(url, { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((j) => alive && setData(j.series ?? []))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [url, enabled, data, failed, attempt]);
  const retry = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
  };
  return { data, failed, retry };
}

export function PortfolioHistoryChart({
  base,
  bare = false,
  presetPerf,
  presetSnaps,
}: {
  base: string;
  /** Sin tarjeta propia: para incrustarla en un panel que ya la tiene. */
  bare?: boolean;
  /** Series precargadas (vistas previas con datos de ejemplo): no hace fetch. */
  presetPerf?: Point[];
  presetSnaps?: Snapshot[];
}) {
  const [mode, setMode] = useState<Mode>("rendimiento");
  const [metric, setMetric] = useState<Metric>("netWorth");
  const [range, setRange] = useState<Range>("1M");
  const color = useThemeColors();
  const reducedMotion = usePrefersReducedMotion();

  const perfQ = useSeries<Point>("/api/portfolio/history", mode === "rendimiento", presetPerf);
  const snapQ = useSeries<Snapshot>("/api/portfolio/snapshots", mode === "historial", presetSnaps);
  const perf = perfQ.data;
  const snaps = snapQ.data;
  const active = mode === "rendimiento" ? perfQ : snapQ;

  const series: Point[] | null = useMemo(() => {
    if (mode === "rendimiento") return perf;
    if (!snaps) return null;
    return snaps.map((s) => ({
      date: s.day,
      value: metric === "netWorth" ? s.netWorth : s.investments,
      cost: metric === "investments" ? s.investmentCost : undefined,
    }));
  }, [mode, perf, snaps, metric]);

  const data = useMemo(() => {
    if (!series) return [];
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - RANGE_DAYS[range]);
    return series.filter((p) => new Date(p.date) >= cutoff);
  }, [series, range]);

  const change = useMemo(() => {
    if (data.length < 2) return null;
    const first = data[0].value;
    const last = data[data.length - 1].value;
    return { abs: last - first, pct: first > 0 ? ((last - first) / first) * 100 : 0 };
  }, [data]);

  const c = (v: number) => fmtCurrency(v, base);
  // Con un rango estrecho, redondear a miles repite etiquetas (8k, 8k, 8k, 7k):
  // se añade un decimal cuando el rango no llega a 4.000.
  const span = data.length
    ? Math.max(...data.map((p) => p.value)) - Math.min(...data.map((p) => p.value))
    : 0;
  const tickK = (v: number) =>
    Math.abs(v) >= 1000
      ? `${(v / 1000).toFixed(span > 0 && span < 4000 ? 1 : 0).replace(".", ",")}k`
      : String(Math.round(v));
  const fmtDate = (d: string) => {
    const date = new Date(d);
    return range === "1A"
      ? date.toLocaleDateString("es-ES", { month: "short" })
      : date.toLocaleDateString("es-ES", { day: "2-digit", month: "short" });
  };
  const info = MODE_INFO[mode];
  const loading = series == null && !active.failed;
  const showCost = mode === "historial" && metric === "investments";

  const pill = (active: boolean) =>
    active
      ? { background: "var(--accent)", color: "var(--on-accent)" }
      : { background: "var(--surface-2)", color: "var(--muted)" };

  return (
    <div className={bare ? "" : "card p-6"}>
      <div className="flex gap-1 mb-4" role="tablist" aria-label="Tipo de gráfica">
        {(Object.keys(MODE_INFO) as Mode[]).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`text-sm font-medium px-3 py-1.5 rounded-md transition-colors ${
              mode === m ? "bg-[var(--surface-2)] text-[var(--foreground)]" : "text-muted hover:text-[var(--foreground)]"
            }`}
          >
            {MODE_INFO[m].tab}
          </button>
        ))}
      </div>

      <div className="flex items-start justify-between gap-4 mb-4 flex-wrap">
        <div className="max-w-xl">
          <h3 className="font-semibold">{info.title}</h3>
          <p className="text-xs text-muted mt-0.5">{info.help}</p>
          {change && (
            <div className="text-sm mt-1.5">
              <span className={change.abs >= 0 ? "text-positive" : "text-negative"}>
                {change.abs >= 0 ? "+" : ""}
                {c(change.abs)} · {fmtPct(change.pct)}
              </span>
              <span className="text-muted">
                {" "}
                en {labelFor(range)}
                {mode === "historial" && " (incluye aportaciones y ventas)"}
              </span>
            </div>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex gap-1">
            {(["1S", "1M", "1A"] as Range[]).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className="text-xs font-semibold rounded-md px-3 py-1.5 transition-colors"
                style={pill(range === r)}
              >
                {r}
              </button>
            ))}
          </div>
          {mode === "historial" && (
            <div className="flex gap-1">
              {(
                [
                  ["netWorth", "Patrimonio"],
                  ["investments", "Inversiones"],
                ] as [Metric, string][]
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setMetric(k)}
                  className="text-xs font-semibold rounded-md px-3 py-1.5 transition-colors"
                  style={pill(metric === k)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {active.failed ? (
        <div className="h-64 grid place-items-center text-sm text-muted text-center px-4">
          <div>
            <p>No se pudieron cargar los datos. Puede ser un fallo puntual de la base de datos o de las cotizaciones.</p>
            <button onClick={active.retry} className="btn btn-ghost text-sm mt-3">
              Reintentar
            </button>
          </div>
        </div>
      ) : loading ? (
        <div className="h-64 grid place-items-center text-sm text-muted">Cargando…</div>
      ) : data.length < 2 ? (
        <div className="h-64 grid place-items-center text-sm text-muted text-center px-4">
          {mode === "historial" ? (
            <div className="max-w-sm">
              <p>
                El historial real empieza a guardarse ahora: cada día se toma una foto de tu
                patrimonio. En unos días verás aquí su evolución.
              </p>
              {series && series.length === 1 && (
                <p className="mt-2 text-[var(--foreground)]">
                  Hoy: <span className="font-semibold tabular-nums">{c(series[0].value)}</span>
                </p>
              )}
            </div>
          ) : series && series.length === 0 ? (
            "Añade inversiones con cotización para ver su evolución histórica."
          ) : (
            "Sin suficientes datos en este rango."
          )}
        </div>
      ) : (
        <>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="pf-hist" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color.accent} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={color.accent} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={color.grid} vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={fmtDate}
                  tick={{ fill: color.muted, fontSize: 11 }}
                  minTickGap={28}
                />
                <YAxis
                  tick={{ fill: color.muted, fontSize: 11 }}
                  width={48}
                  tickFormatter={tickK}
                  domain={["auto", "auto"]}
                />
                <Tooltip
                  formatter={(v, name) => [c(Number(v)), name === "cost" ? "Coste" : "Valor"]}
                  labelFormatter={(d) => new Date(String(d)).toLocaleDateString("es-ES")}
                  contentStyle={{
                    background: "var(--surface-2)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    color: "var(--foreground)",
                  }}
                  itemStyle={{ color: "var(--foreground)" }}
                  labelStyle={{ color: "var(--muted)" }}
                />
                <Area
                  type="monotone"
                  isAnimationActive={!reducedMotion}
                  dataKey="value"
                  stroke={color.accent}
                  strokeWidth={2}
                  fill="url(#pf-hist)"
                />
                {showCost && (
                  <Line
                    type="monotone"
                    isAnimationActive={!reducedMotion}
                    dataKey="cost"
                    stroke={color.muted}
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    dot={false}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {showCost && (
            <p className="mt-2 text-xs text-muted">
              Línea discontinua: lo invertido (coste). La distancia hasta el valor es tu ganancia
              o pérdida.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function labelFor(r: Range): string {
  return r === "1S" ? "la última semana" : r === "1M" ? "el último mes" : "el último año";
}
