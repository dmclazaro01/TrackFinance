import type { PortfolioSnapshot } from "@/lib/portfolio";
import { accountTxDelta, cashEffective } from "@/lib/calc";

/** Procedencia de una cifra. Una cifra sin etiqueta es un dato (fijado por ti o
 *  en vivo); «estimado» se calcula a partir de otros datos; «desfasado» no
 *  tiene cotización diaria. Va en texto, no en color. */
export type Provenance = "verified" | "estimated" | "stale";

const LABEL: Record<Provenance, string> = {
  verified: "Dato",
  estimated: "estimado",
  stale: "desfasado",
};

/** Etiqueta junto a una cifra. Para un dato verificado no pinta nada. */
export function Tag({ kind, why }: { kind: Provenance; /** Motivo: tooltip y lectores de pantalla. */ why?: string }) {
  if (kind === "verified") return null;
  const text = why ? `${LABEL[kind]}: ${why}` : LABEL[kind];
  return (
    <span className="lm-tag" data-kind={kind} title={text} aria-label={text}>
      {LABEL[kind]}
    </span>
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
