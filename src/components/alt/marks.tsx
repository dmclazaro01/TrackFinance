import type { PortfolioSnapshot } from "@/lib/portfolio";
import { accountTxDelta, cashEffective } from "@/lib/calc";

/** Procedencia de una cifra. La forma la distingue sin depender del color:
 *  macizo = dato, rayado = estimación, hueco = desfasado. */
export type Provenance = "verified" | "estimated" | "stale";

const LABEL: Record<Provenance, string> = {
  verified: "Dato verificado o en vivo",
  estimated: "Estimado",
  stale: "Desfasado",
};

export function ThreadMark({ kind, why }: { kind: Provenance; /** Motivo: tooltip y lectores de pantalla. */ why?: string }) {
  const text = why ? `${LABEL[kind]}: ${why}` : LABEL[kind];
  return <span className="alt-mk" data-kind={kind} role="img" aria-label={text} title={text} />;
}

/** Muestra de procedencia con el color de una categoría (leyenda del hilo). */
export function Swatch({ kind, color }: { kind: Provenance; color: string }) {
  return <span className="alt-sw" data-kind={kind} style={{ "--c": color } as React.CSSProperties} aria-hidden="true" />;
}

export function MarkLegend() {
  return (
    <div className="alt-legend" aria-label="Leyenda de marcas">
      {(["verified", "estimated", "stale"] as Provenance[]).map((k) => (
        <span key={k}>
          <span className="alt-mk" data-kind={k} aria-hidden="true" style={{ margin: 0, height: 12 }} />
          {k === "verified" && "dato verificado o en vivo"}
          {k === "estimated" && "estimado: calculado a partir de otros datos"}
          {k === "stale" && "desfasado: sin cotización diaria"}
        </span>
      ))}
    </div>
  );
}

/** ¿Algún saldo se ha proyectado desde el último que fijaste el usuario? */
function cashIsProjected(data: PortfolioSnapshot): boolean {
  return data.cash.some((a) => {
    const eff = cashEffective(a, accountTxDelta(a, data.transactions, data.insurances, data.properties, data.debts));
    return Math.abs(eff.effectiveBalance - a.balance) > 0.005;
  });
}

const hasDca = (data: PortfolioSnapshot) => data.holdings.some((h) => h.dcaInvested > 0);

/** Efectivo: estimado si algún saldo está proyectado o si se le descuenta el DCA. */
export function cashProvenance(data: PortfolioSnapshot): { kind: Provenance; why: string } {
  const why: string[] = [];
  if (cashIsProjected(data)) why.push("saldos proyectados desde el último que fijaste");
  if (hasDca(data)) why.push("descuenta lo aportado vía DCA");
  return why.length ? { kind: "estimated", why: why.join("; ") } : { kind: "verified", why: "saldos fijados por ti" };
}

/** Procedencia del patrimonio neto: desfasado > estimado > verificado, con motivos. */
export function netWorthProvenance(data: PortfolioSnapshot): { kind: Provenance; why: string; reasons: string[] } {
  const reasons: string[] = [];
  const stale = data.stalePrices.length;
  if (stale > 0) reasons.push(`${stale} ${stale === 1 ? "precio desfasado" : "precios desfasados"}`);
  if (data.properties.some((p) => p.autoValuation && p.appraisedValue != null)) reasons.push("la tasación del inmueble es una estimación");
  if (data.properties.some((p) => p.hasMortgage) || data.debts.length > 0) reasons.push("el capital pendiente se calcula con el cuadro de amortización");
  const cash = cashProvenance(data);
  if (cash.kind === "estimated") reasons.push(cash.why);
  const kind: Provenance = stale > 0 ? "stale" : reasons.length > 0 ? "estimated" : "verified";
  return { kind, why: reasons.join("; ") || "todo viene de saldos fijados por ti y cotizaciones en vivo", reasons };
}
