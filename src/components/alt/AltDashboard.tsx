"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import dynamic from "next/dynamic";
import type { PortfolioSnapshot } from "@/lib/portfolio";
import { activeDcaPause, fmtCurrency, fmtPct, type EnrichedHolding } from "@/lib/calc";
import { ArrowDownIcon, RefreshIcon } from "@/components/icons";
import { ThemeToggle } from "@/components/ThemeToggle";
import { TYPE_LABEL } from "@/components/dashboard/labels";
import { DeleteButton } from "@/components/dashboard/widgets";
import {
  AddHoldingButton,
  EditHoldingButton,
  SellHoldingButton,
  TransferHoldingButton,
  AddTransactionButton,
} from "@/components/Manage";
import { Tag, cashProvenance, netWorthProvenance, type Provenance } from "./marks";
import { eur0 } from "./format";
import { useLivePortfolio } from "./useLivePortfolio";
import {
  CashDebtSection,
  InsuranceSection,
  MovementsSection,
  ProfileSection,
  PropertiesSection,
} from "./AltSections";

type Point = { date: string; value: number };
type Snap = { day: string; netWorth: number; investments: number; investmentCost: number };

const PortfolioHistoryChart = dynamic(
  () => import("@/components/PortfolioHistoryChart").then((m) => m.PortfolioHistoryChart),
  { ssr: false, loading: () => <div className="h-72 rounded-sm" style={{ background: "var(--ground-alt)" }} aria-busy="true" /> },
);

const NAV = [
  { id: "resumen", label: "Resumen" },
  { id: "inversiones", label: "Inversiones" },
  { id: "inmuebles", label: "Inmuebles" },
  { id: "cuentas", label: "Cuentas" },
  { id: "movimientos", label: "Movimientos" },
  { id: "seguros", label: "Seguros" },
  { id: "perfil", label: "Nómina" },
] as const;

/**
 * La cifra cuenta desde 0 al cargar y, cuando llegan precios nuevos, se desliza hasta el valor
 * nuevo. Vive en su propio componente para que solo se repinte ella a 60 fps, no todo el panel.
 */
function CountFig({ value, format }: { value: number; format: (v: number) => string }) {
  const [shown, setShown] = useState<number | null>(null);
  const shownRef = useRef(value);
  const started = useRef(false);
  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const first = !started.current;
    if (first) {
      started.current = true;
      shownRef.current = 0;
    }
    const from = shownRef.current;
    const ms = first ? 1200 : 600;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      const v = from + (value - from) * (1 - Math.pow(1 - p, 4));
      shownRef.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  // `shown` es null hasta que arranca la animación (y siempre con movimiento reducido): se pinta el valor real.
  return <>{format(shown ?? value)}</>;
}

/** Sección visible en pantalla, para marcar el enlace activo (aria-current). */
function useActiveSection(ids: readonly string[]) {
  const [active, setActive] = useState<string>(ids[0]);
  useEffect(() => {
    const els = ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    if (els.length === 0 || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-25% 0px -60% 0px" },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [ids]);
  return active;
}

const monthLabel = () => new Date().toLocaleDateString("es-ES", { month: "long", year: "numeric" }).replace(" de ", " ");
const dayLabel = (ymd: string) => new Date(`${ymd}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(".", "");

export default function AltDashboard({
  initial,
  user,
  signOutSlot,
  preview,
  previewSeries,
  monthBase,
}: {
  initial: PortfolioSnapshot;
  user: { name?: string | null; email?: string | null; image?: string | null };
  signOutSlot?: ReactNode;
  /** Vista previa con datos de ejemplo: sin peticiones al servidor. */
  preview?: { currentHref: string };
  previewSeries?: { perf: Point[]; snaps: Snap[] };
  /** Última foto de patrimonio anterior a este mes, para la variación mensual. */
  monthBase?: { day: string; netWorth: number } | null;
}) {
  const { data, refreshing, refresh, age } = useLivePortfolio(initial, !preview);
  const { summary, holdings, stalePrices } = data;
  const base = summary.base;
  const c = (v: number) => eur0(v, base);
  const active = useActiveSection(NAV.map((n) => n.id));
  const np = useMemo(() => netWorthProvenance(data), [data]);
  const cashP = useMemo(() => cashProvenance(data), [data]);
  const currentHref = preview?.currentHref ?? "/dashboard";
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const hasAppraisal = data.properties.some((p) => p.autoValuation && p.appraisedValue != null);
  const hasDca = holdings.some((h) => h.dcaInvested > 0);
  const staleCount = stalePrices.length;
  // Las cuatro partidas del patrimonio: lo que dibuja la barra y lo que cuenta la fila.
  const assets: { key: string; label: string; note: string; value: number; color: string; kind: Provenance; why: string }[] = [
    {
      key: "viv",
      label: "Vivienda",
      note: `${data.properties.length} ${data.properties.length === 1 ? "inmueble" : "inmuebles"}`,
      value: summary.realEstate,
      color: "var(--foreground)",
      kind: hasAppraisal ? "estimated" : "verified",
      why: hasAppraisal ? "tasación calculada con el Catastro, el MIVAU y tus referencias" : "valor fijado por ti",
    },
    {
      key: "inv",
      label: "Inversiones",
      note: `${holdings.length} ${holdings.length === 1 ? "posición" : "posiciones"}${staleCount > 0 ? ` · ${staleCount} sin cotización` : ""}`,
      value: summary.investments,
      color: "var(--accent)",
      kind: staleCount > 0 ? "stale" : "verified",
      why: staleCount > 0 ? `${staleCount} sin cotización diaria` : "precios en vivo",
    },
    {
      key: "efe",
      label: "Efectivo",
      note: `${data.cash.length} ${data.cash.length === 1 ? "cuenta" : "cuentas"}${hasDca ? " · menos lo aportado por DCA" : ""}`,
      value: summary.cash,
      color: "var(--muted)",
      kind: cashP.kind,
      why: cashP.why,
    },
  ];
  const barParts = assets.filter((a) => a.value > 0);
  const totalAssets = barParts.reduce((s, a) => s + a.value, 0) || 1;
  const barLabel =
    "Composición del activo: " + barParts.map((a) => `${a.label} ${Math.round((a.value / totalAssets) * 100)} %`).join(", ");

  // Variación del patrimonio frente a la última foto del mes anterior (o decirlo).
  const monthDelta = monthBase ? summary.netWorth - monthBase.netWorth : null;
  const sources = [
    hasAppraisal && "Vivienda: Catastro, Ministerio de Vivienda y tus referencias de valoración",
    `Inversiones: Yahoo Finance, ${age}`,
    cashP.kind === "estimated" && "Efectivo: los saldos que fijaste, proyectados con tus movimientos",
  ].filter(Boolean) as string[];

  return (
    <div className="lm-root">
      <a href="#resumen" className="lm-skip">
        Saltar al contenido
      </a>
      <header className="lm-bar">
        <div className="lm-wrap">
          <a href="#resumen" className="lm-brand">
            TrackFinance
          </a>
          <nav className="lm-nav" aria-label="Secciones">
            {NAV.map(({ id, label }) => (
              <a key={id} href={`#${id}`} aria-current={active === id ? "true" : undefined}>
                {label}
              </a>
            ))}
          </nav>
          <div className="lm-bar-acts">
            <button
              type="button"
              className="btn btn-ghost lm-hide-xs"
              onClick={refresh}
              disabled={refreshing || !!preview}
              title="Volver a pedir los precios"
              aria-label="Actualizar precios"
            >
              <RefreshIcon size={16} />
            </button>
            <span className="lm-hide-xs">
              <ThemeToggle />
            </span>
            <AddTransactionButton accounts={data.cash} />
            {!preview && <span className="lm-hide-narrow">{signOutSlot}</span>}
            <button type="button" className="btn btn-ghost lm-menu-btn" aria-expanded={menuOpen} aria-controls="lm-sheet" onClick={() => setMenuOpen((o) => !o)}>
              {menuOpen ? "Cerrar" : "Menú"}
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <nav id="lm-sheet" className="lm-sheet" aria-label="Secciones (menú)">
          {NAV.map(({ id, label }) => (
            <a key={id} href={`#${id}`} aria-current={active === id ? "true" : undefined} onClick={() => setMenuOpen(false)}>
              {label}
            </a>
          ))}
          <a href={currentHref} onClick={() => setMenuOpen(false)}>
            Ver diseño actual
          </a>
          <div className="lm-sheet-tools">
            <ThemeToggle />
            <button type="button" className="btn btn-ghost" onClick={refresh} disabled={refreshing || !!preview}>
              <RefreshIcon size={16} />
              {refreshing ? "Actualizando" : "Actualizar precios"}
            </button>
          </div>
          {!preview && (
            <div className="flex items-center gap-3" style={{ paddingTop: 24 }}>
              <span className="lm-small lm-muted truncate flex-1">{user.name ?? user.email}</span>
              {signOutSlot}
            </div>
          )}
        </nav>
      )}

      <main>
        <section id="resumen" aria-label="Resumen" className="lm-hero">
          <div className="lm-wrap">
            <h1 className="lm-enter">
              Patrimonio neto <span suppressHydrationWarning>· {monthLabel()}</span>
            </h1>
            <p className="lm-fig lm-enter" suppressHydrationWarning>
              <CountFig value={summary.netWorth} format={c} />
            </p>
            <p className="lm-delta lm-enter">
              {monthDelta != null && monthBase ? (
                <>
                  <span className={monthDelta >= 0 ? "text-positive" : "text-negative"}>
                    {monthDelta >= 0 ? "+" : "−"}
                    {c(Math.abs(monthDelta))}
                  </span>{" "}
                  <span>desde el {dayLabel(monthBase.day)}</span>
                </>
              ) : (
                <span>Aún no hay foto del mes anterior con la que comparar.</span>
              )}
              <span className="lm-hero-sub" style={{ display: "block", fontSize: 16, lineHeight: "24px" }}>
                {summary.dayChange >= 0 ? "+" : "−"}
                {fmtCurrency(Math.abs(summary.dayChange), base)} hoy en inversiones · precios {age}
                {preview ? " · datos de ejemplo: los formularios no guardan nada aquí" : ""}
              </span>
            </p>

            {staleCount > 0 && (
              <p className="lm-alert" role="status">
                Sin cotización diaria para <strong className="lm-strong">{stalePrices.join(", ")}</strong>: se valoran a su último precio hasta que el
                mercado responda.
              </p>
            )}

            <div className="lm-comp" role="img" aria-label={barLabel}>
              {barParts.map((a, i) => (
                <i key={a.key} style={{ flexGrow: a.value, "--c": a.color, "--i": i } as CSSProperties} title={`${a.label}: ${a.why}`} />
              ))}
            </div>
            <dl className="lm-parts">
              {assets.map((a) => (
                <div key={a.key} style={{ "--c": a.color } as CSSProperties}>
                  <dt>{a.label}</dt>
                  <dd>
                    {c(a.value)}
                    <Tag kind={a.kind} why={a.why} />
                    <small>{a.note}</small>
                  </dd>
                </div>
              ))}
              <div style={{ "--c": "var(--negative)" } as CSSProperties}>
                <dt>Pasivo</dt>
                <dd>
                  −{c(summary.liabilities)}
                  <small>Hipoteca y deudas</small>
                </dd>
              </div>
            </dl>

            <p className="lm-src">
              {np.kind === "verified" ? "Todo sale de saldos y cotizaciones. " : "Cifra no cerrada: «estimado» se calcula a partir de otros datos y «desfasado» no tiene cotización diaria. "}
              Procedencia: {sources.join(" · ")}.
            </p>

            <div className="lm-evo">
              <h2>Evolución</h2>
              <PortfolioHistoryChart base={base} bare presetPerf={previewSeries?.perf} presetSnaps={previewSeries?.snaps} />
            </div>
          </div>
        </section>

        <PositionsSection data={data} />
        <PropertiesSection data={data} />
        <CashDebtSection data={data} />
        <MovementsSection data={data} />
        <InsuranceSection data={data} />
        <ProfileSection data={data} />
      </main>

      <footer className="lm-foot">
        <div className="lm-wrap" suppressHydrationWarning>
          Última actualización {new Date(data.updatedAt).toLocaleTimeString("es-ES")} · Datos vía Yahoo Finance y Ministerio de Vivienda · No es
          asesoramiento financiero.
        </div>
      </footer>
    </div>
  );
}

// ── Inversiones ───────────────────────────────────────────────────────────
type SortKey = "value" | "pl";

const monthYear = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { month: "short", year: "numeric" }).replace(".", "");

/** Línea de estado del DCA. Una pausa no borra nada: la fila sigue visible. */
function dcaLine(h: EnrichedHolding, c: (v: number) => string): { text: string; off: boolean } | null {
  if (h.dcaAmount <= 0) return null;
  const pause = activeDcaPause(h.dcaPauses);
  if (pause && new Date(pause.from) <= new Date()) {
    return { text: `desde ${monthYear(pause.from)} · aportado ${c(h.dcaInvested)}`, off: true };
  }
  const plan = `DCA ${eur0(h.dcaAmount, h.currency)}/mes · aportado ${c(h.dcaInvested)} en ${h.dcaContributions}`;
  return { text: pause ? `${plan} · se pausa en ${monthYear(pause.from)}` : plan, off: false };
}

function PositionsSection({ data }: { data: PortfolioSnapshot }) {
  const { holdings, summary, cash } = data;
  const c = (v: number) => eur0(v, summary.base);
  const [sort, setSort] = useState<SortKey>("value");
  const total = summary.investments || 1;
  const rows = useMemo(
    () => [...holdings].sort((a, b) => (sort === "value" ? b.marketValueBase - a.marketValueBase : b.plPct - a.plPct)),
    [holdings, sort],
  );
  return (
    <section id="inversiones" aria-labelledby="h-inversiones" className="lm-sec lm-inv">
      <div className="lm-wrap">
        <div className="lm-sec-h">
          <div>
            <h2 id="h-inversiones">Inversiones</h2>
            <p>Acciones, fondos y cripto con precios en vivo. La barra es el peso de cada posición en el total invertido.</p>
          </div>
          <div className="lm-acts">
            <SellHoldingButton holdings={holdings} accounts={cash} />
            <TransferHoldingButton holdings={holdings} accounts={cash} />
            <AddHoldingButton holdings={holdings} accounts={cash} />
          </div>
        </div>
        {holdings.length === 0 ? (
          <div className="lm-empty">Aún no has añadido inversiones. Busca por ISIN o ticker para empezar.</div>
        ) : (
          <div>
            {/* Tabla real; los roles ARIA explícitos mantienen la semántica aunque el CSS cambie el display. */}
            <table className="lm-list" role="table" aria-label="Posiciones">
              <thead role="rowgroup">
                <tr className="lm-head lm-pos" role="row">
                  <th scope="col" role="columnheader" className="lm-th-plain">Posición</th>
                  <th scope="col" role="columnheader" className="lm-th-plain" style={{ textAlign: "right" }}>Participaciones</th>
                  <th scope="col" role="columnheader" className="lm-th-plain">Peso</th>
                  <th scope="col" role="columnheader" aria-sort={sort === "value" ? "descending" : "none"} style={{ textAlign: "right" }}>
                    <button type="button" className="lm-sort" aria-pressed={sort === "value"} onClick={() => setSort("value")}>
                      Valor <ArrowDownIcon size={12} />
                    </button>
                  </th>
                  <th scope="col" role="columnheader" aria-sort={sort === "pl" ? "descending" : "none"} style={{ textAlign: "right" }}>
                    <button type="button" className="lm-sort" aria-pressed={sort === "pl"} onClick={() => setSort("pl")}>
                      Rentabilidad <ArrowDownIcon size={12} />
                    </button>
                  </th>
                  <th scope="col" role="columnheader" className="lm-th-plain">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup">
              {rows.map((h) => {
                const dca = dcaLine(h, c);
                const share = (h.marketValueBase / total) * 100;
                return (
                  <tr key={h.id} role="row" className="lm-row lm-pos" data-off={dca?.off ? "true" : undefined}>
                    <td role="cell" className="c-name">
                      <b>{h.name}</b>
                      <div className="lm-note">
                        {TYPE_LABEL[h.type] ?? h.type} · {h.isin ?? h.symbol}
                        {!h.live && " · sin cotización diaria, valorada a su último precio"}
                      </div>
                      {dca && (
                        <div className="lm-note">
                          {dca.off ? (
                            <>
                              <span className="lm-off">DCA en pausa</span> {dca.text}
                            </>
                          ) : (
                            dca.text
                          )}
                        </div>
                      )}
                    </td>
                    <td role="cell" className="c-part c-num">{h.quantity.toLocaleString("es-ES", { maximumFractionDigits: 2 })}</td>
                    <td role="cell" className="c-bar">
                      <div className="lm-wbar" role="img" aria-label={`${share.toFixed(1)} % del total invertido`}>
                        <i style={{ width: `${Math.min(100, share)}%` }} />
                      </div>
                    </td>
                    <td role="cell" className="c-value c-num">
                      {c(h.marketValueBase)}
                      <Tag kind={h.live ? "verified" : "stale"} why="sin cotización diaria" />
                    </td>
                    <td role="cell" className={`c-pl c-num ${h.plBase >= 0 ? "text-positive" : "text-negative"}`}>
                      <span className="lm-only-narrow">{c(h.plBase)} · </span>
                      {fmtPct(h.plPct)}
                    </td>
                    <td role="cell" className="c-act">
                      <EditHoldingButton holding={h} />
                      <DeleteButton id={h.id} kind="holding" name={h.name} />
                    </td>
                  </tr>
                );
              })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
