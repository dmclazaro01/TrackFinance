"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import type { PortfolioSnapshot } from "@/lib/portfolio";
import { activeDcaPause, fmtCurrency, fmtPct, type EnrichedHolding } from "@/lib/calc";
import {
  ArrowDownIcon,
  BuildingIcon,
  ChevronLeftIcon,
  HomeIcon,
  ListIcon,
  MoreIcon,
  RefreshIcon,
  ShieldIcon,
  TrendIcon,
  UserIcon,
  WalletIcon,
} from "@/components/icons";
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
import { MarkLegend, Swatch, ThreadMark, cashProvenance, netWorthProvenance, type Provenance } from "./marks";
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
  { ssr: false, loading: () => <div className="h-72 rounded-sm" style={{ background: "var(--surface-2)" }} aria-busy="true" /> },
);

const NAV = [
  { id: "resumen", label: "Resumen", icon: HomeIcon },
  { id: "inversiones", label: "Inversiones", icon: TrendIcon },
  { id: "inmuebles", label: "Inmuebles", icon: BuildingIcon },
  { id: "cuentas", label: "Cuentas", icon: WalletIcon },
  { id: "movimientos", label: "Movimientos", icon: ListIcon },
  { id: "seguros", label: "Seguros", icon: ShieldIcon },
  { id: "perfil", label: "Nómina", icon: UserIcon },
] as const;
/** En móvil: las tres tareas más frecuentes (PRODUCT.md) + Resumen, y el resto en «Más». */
const TABS = ["resumen", "inversiones", "movimientos", "cuentas"] as const;
const MORE = ["inmuebles", "seguros", "perfil"] as const;
const navItem = (id: string) => NAV.find((n) => n.id === id)!;

/** Sección visible en pantalla, para marcar el carril (aria-current). */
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

  const hasAppraisal = data.properties.some((p) => p.autoValuation && p.appraisedValue != null);
  const hasDca = holdings.some((h) => h.dcaInvested > 0);
  const staleCount = stalePrices.length;
  // Composición del activo: lo que dibuja el hilo y lo que cuenta la leyenda.
  const assets: {
    key: string;
    label: string;
    note: string;
    value: number;
    color: string;
    kind: Provenance;
    why: string;
  }[] = [
    {
      key: "viv",
      label: "Vivienda",
      note: `${data.properties.length} ${data.properties.length === 1 ? "inmueble" : "inmuebles"}${hasAppraisal ? " · tasación estimada" : ""}`,
      value: summary.realEstate,
      color: "var(--viv)",
      kind: hasAppraisal ? "estimated" : "verified",
      why: hasAppraisal ? "tasación calculada con el Catastro, el MIVAU y tus referencias" : "valor fijado por ti",
    },
    {
      key: "inv",
      label: "Inversiones",
      note: `${holdings.length} ${holdings.length === 1 ? "posición" : "posiciones"}${staleCount > 0 ? ` · ${staleCount} sin cotización` : ""}`,
      value: summary.investments,
      color: "var(--inv)",
      kind: staleCount > 0 ? "stale" : "verified",
      why: staleCount > 0 ? `${staleCount} sin cotización diaria` : "precios en vivo",
    },
    {
      key: "efe",
      label: "Efectivo",
      note: `${data.cash.length} ${data.cash.length === 1 ? "cuenta" : "cuentas"}${hasDca ? " · menos lo aportado por DCA" : ""}`,
      value: summary.cash,
      color: "var(--efe)",
      kind: cashP.kind,
      why: cashP.why,
    },
  ];
  const threadParts = assets.filter((a) => a.value > 0);
  const totalAssets = threadParts.reduce((s, a) => s + a.value, 0) || 1;
  const threadLabel =
    "Composición del activo: " +
    threadParts
      .map((a) => `${a.label} ${Math.round((a.value / totalAssets) * 100)} % (${a.kind === "verified" ? "dato" : a.kind === "estimated" ? "estimado" : "desfasado"})`)
      .join(", ");

  // Variación del patrimonio frente a la última foto del mes anterior (o decirlo).
  const monthDelta = monthBase ? summary.netWorth - monthBase.netWorth : null;
  const sources = [
    hasAppraisal && "Vivienda: Catastro, Ministerio de Vivienda y tus referencias de valoración",
    `Inversiones: Yahoo Finance, ${age}`,
    cashP.kind === "estimated" && "Efectivo: los saldos que fijaste, proyectados con tus movimientos",
  ].filter(Boolean) as string[];

  return (
    <div className="alt-shell">
      <aside className="alt-rail" aria-label="Navegación">
        <div className="alt-brand">
          Track<i>Finance</i>
        </div>
        <nav aria-label="Secciones">
          {NAV.map(({ id, label, icon: Icon }) => (
            <a key={id} href={`#${id}`} className="alt-link" aria-current={active === id ? "true" : undefined}>
              <Icon /> {label}
            </a>
          ))}
          <a href={currentHref} className="alt-link">
            <ChevronLeftIcon /> Diseño actual
          </a>
        </nav>
        <div className="alt-live" suppressHydrationWarning>
          precios · {age}
        </div>
        {!preview && (
          <div className="hidden lg:flex items-center gap-2 px-3 pb-1 text-sm" style={{ color: "var(--rail-muted)" }}>
            <span className="truncate flex-1">{user.name ?? user.email}</span>
            {signOutSlot}
          </div>
        )}
      </aside>

      <main className="alt-main">
        <section id="resumen" aria-label="Resumen" className="flex flex-col gap-4">
          <header className="alt-hd">
            <div>
              <h1 suppressHydrationWarning>Resumen · {monthLabel()}</h1>
              <p className="sub">
                {preview
                  ? "Vista previa con datos de ejemplo: los formularios no guardan nada aquí."
                  : "Lo estimado se marca como tal: junto a cada cifra verás de dónde sale."}
              </p>
            </div>
            <div className="alt-acts">
              <ThemeToggle />
              <button
                className="btn btn-ghost text-sm"
                onClick={refresh}
                disabled={refreshing || !!preview}
                title="Volver a pedir los precios"
                aria-label="Actualizar precios"
              >
                <RefreshIcon size={16} />
                <span className="alt-hide-narrow">{refreshing ? "Actualizando…" : "Actualizar precios"}</span>
              </button>
              <SellHoldingButton holdings={holdings} accounts={data.cash} />
              <AddTransactionButton accounts={data.cash} />
              {!preview && <div className="lg:hidden">{signOutSlot}</div>}
            </div>
          </header>

          {staleCount > 0 && (
            <div className="alt-alert" role="status">
              <span>
                Sin cotización diaria para <strong>{stalePrices.join(", ")}</strong>: se valoran a su último precio hasta que el mercado
                responda.
              </span>
            </div>
          )}

          <div className="alt-nw">
            <div className="alt-thread" role="img" aria-label={threadLabel}>
              {threadParts.map((a) => (
                <i key={a.key} data-kind={a.kind} style={{ flexGrow: a.value, "--c": a.color } as React.CSSProperties} title={`${a.label}: ${a.why}`} />
              ))}
            </div>
            <div className="alt-nw-main">
              <div>
                <div className="alt-lbl">Patrimonio neto</div>
                <div className="alt-fig">{c(summary.netWorth)}</div>
                {monthDelta != null && monthBase ? (
                  <div className={`alt-delta ${monthDelta >= 0 ? "text-positive" : "text-negative"}`}>
                    {monthDelta >= 0 ? "+" : "−"}
                    {c(Math.abs(monthDelta))} <span>desde el {dayLabel(monthBase.day)}</span>
                  </div>
                ) : (
                  <div className="alt-delta">
                    <span>Aún no hay foto del mes anterior con la que comparar.</span>
                  </div>
                )}
                <div className="alt-note" style={{ marginTop: 4 }}>
                  {summary.dayChange >= 0 ? "+" : "−"}
                  {fmtCurrency(Math.abs(summary.dayChange), base)} hoy en inversiones
                </div>
                <p className="alt-note alt-why">
                  {np.kind === "verified" ? "Todo sale de saldos y cotizaciones." : "Cifra no cerrada: las marcas indican qué parte es estimada o desfasada."}
                </p>
              </div>
              <div>
                {assets.map((a) => (
                  <div key={a.key} className="alt-lrow">
                    <Swatch kind={a.kind} color={a.color} />
                    <div className="min-w-0">
                      <div className="nm">{a.label}</div>
                      <div className="alt-note">{a.note}</div>
                    </div>
                    <b>{c(a.value)}</b>
                  </div>
                ))}
                <div className="alt-lrow">
                  <Swatch kind="estimated" color="var(--pas)" />
                  <div className="min-w-0">
                    <div className="nm">Pasivo</div>
                    <div className="alt-note">Hipoteca y deudas</div>
                  </div>
                  <b>−{c(summary.liabilities)}</b>
                </div>
              </div>
            </div>
            <div className="alt-nw-foot">
              <MarkLegend />
              <p className="alt-src">Procedencia · {sources.join(" · ")}</p>
            </div>
          </div>

          <div className="alt-panel alt-evo">
            <PortfolioHistoryChart base={base} bare presetPerf={previewSeries?.perf} presetSnaps={previewSeries?.snaps} />
          </div>
        </section>

        <PositionsSection data={data} />
        <PropertiesSection data={data} />
        <CashDebtSection data={data} />
        <MovementsSection data={data} />
        <InsuranceSection data={data} />
        <ProfileSection data={data} />

        <p className="alt-foot" suppressHydrationWarning>
          Última actualización {new Date(data.updatedAt).toLocaleTimeString("es-ES")} · Datos vía Yahoo Finance y Ministerio de
          Vivienda · No constituye asesoramiento financiero.
        </p>
      </main>

      <nav className="alt-tabbar" aria-label="Secciones (móvil)">
        {TABS.map((id) => {
          const { label, icon: Icon } = navItem(id);
          return (
            <a key={id} href={`#${id}`} aria-current={active === id ? "true" : undefined}>
              <Icon size={20} />
              {label}
            </a>
          );
        })}
        <MoreMenu active={active} currentHref={currentHref} />
      </nav>
    </div>
  );
}

/** «Más»: las secciones menos frecuentes y el enlace al diseño actual. */
function MoreMenu({ active, currentHref }: { active: string; currentHref: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  const inMore = (MORE as readonly string[]).includes(active);
  return (
    <div className="alt-more">
      <button type="button" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)} data-current={inMore ? "true" : undefined}>
        <MoreIcon size={20} />
        Más
      </button>
      {open && (
        <div className="alt-more-menu" role="menu">
          {MORE.map((id) => {
            const { label, icon: Icon } = navItem(id);
            return (
              <a key={id} href={`#${id}`} role="menuitem" onClick={() => setOpen(false)}>
                <Icon /> {label}
              </a>
            );
          })}
          <a href={currentHref} role="menuitem">
            <ChevronLeftIcon /> Diseño actual
          </a>
        </div>
      )}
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
    <section id="inversiones" aria-labelledby="h-inversiones" style={{ "--cat": "var(--inv)" } as React.CSSProperties}>
      <div className="alt-sec-h">
        <div>
          <h2 id="h-inversiones">Inversiones</h2>
          <p>Acciones, fondos y cripto con precios en vivo. La barra es el peso de cada posición en el total invertido.</p>
        </div>
        <div className="alt-acts">
          <SellHoldingButton holdings={holdings} accounts={cash} />
          <TransferHoldingButton holdings={holdings} accounts={cash} />
          <AddHoldingButton />
        </div>
      </div>
      {holdings.length === 0 ? (
        <div className="alt-empty">Aún no has añadido inversiones. Busca por ISIN o ticker para empezar.</div>
      ) : (
        <div className="alt-flat">
          <div className="alt-hrow alt-pos alt-pos-h" aria-hidden="true">
            <span>Posición</span>
            <span style={{ textAlign: "right" }}>Part.</span>
            <span>Peso</span>
            <span style={{ textAlign: "right" }}>
              <button type="button" className="alt-sort" aria-pressed={sort === "value"} onClick={() => setSort("value")}>
                Valor <ArrowDownIcon size={12} />
              </button>
            </span>
            <span style={{ textAlign: "right" }}>
              <button type="button" className="alt-sort" aria-pressed={sort === "pl"} onClick={() => setSort("pl")}>
                Rentab. <ArrowDownIcon size={12} />
              </button>
            </span>
            <span />
          </div>
          <div className="sr-only" role="group" aria-label="Ordenar posiciones">
            <button type="button" onClick={() => setSort("value")}>Ordenar por valor</button>
            <button type="button" onClick={() => setSort("pl")}>Ordenar por rentabilidad</button>
          </div>
          <ul className="alt-list">
            {rows.map((h) => {
              const dca = dcaLine(h, c);
              const share = (h.marketValueBase / total) * 100;
              return (
                <li key={h.id} className="alt-row alt-pos" data-off={dca?.off ? "true" : undefined}>
                  <div className="c-name">
                    <b>{h.name}</b>
                    <div className="alt-note">
                      {TYPE_LABEL[h.type] ?? h.type} · {h.isin ?? h.symbol}
                      {!h.live && " · sin cotización diaria, valorada a su último precio"}
                    </div>
                    {dca && (
                      <div className="alt-note">
                        {dca.off ? (
                          <>
                            <span className="alt-off">DCA en pausa</span> {dca.text}
                          </>
                        ) : (
                          dca.text
                        )}
                      </div>
                    )}
                  </div>
                  <span className="c-part c-num">{h.quantity.toLocaleString("es-ES", { maximumFractionDigits: 2 })}</span>
                  <div className="c-bar">
                    <div className="alt-wbar" role="img" aria-label={`${share.toFixed(1)} % del total invertido`}>
                      <i style={{ width: `${Math.min(100, share)}%` }} />
                    </div>
                  </div>
                  <span className="c-value c-num">
                    <ThreadMark kind={h.live ? "verified" : "stale"} why={h.live ? "precio en vivo" : "sin cotización diaria"} />
                    {c(h.marketValueBase)}
                  </span>
                  <span className={`c-pl c-num ${h.plBase >= 0 ? "text-positive" : "text-negative"}`}>
                    <span className="alt-only-narrow">{c(h.plBase)} · </span>
                    {fmtPct(h.plPct)}
                  </span>
                  <span className="c-act">
                    <EditHoldingButton holding={h} />
                    <DeleteButton id={h.id} kind="holding" />
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
