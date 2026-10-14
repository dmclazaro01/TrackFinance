import { fmtCurrency } from "@/lib/calc";
import type { AppraisalDetail } from "@/lib/valuationBlend";

/** Fuente de la tasación online y, si la hay, el desglose de la media ponderada
 *  (qué referencias entran, cuánto pesa cada una y cómo se ha actualizado). */
export function AppraisalBreakdown({
  source,
  detail,
  base,
}: {
  source: string | null;
  detail: AppraisalDetail | null;
  base: string;
}) {
  if (!source) return null;
  const c = (v: number) => fmtCurrency(v, base);
  const monthYear = (iso: string) =>
    new Date(iso).toLocaleDateString("es-ES", { month: "short", year: "numeric" });
  const blended = detail?.method === "media-ponderada";

  return (
    <div className="mt-1.5 text-xs text-muted">
      <p>{source}</p>
      {blended && detail && (
        <details className="mt-1">
          <summary className="cursor-pointer select-none text-[var(--accent)] hover:underline underline-offset-2 w-fit">
            Ver desglose
          </summary>
          <ul className="mt-2 space-y-1.5">
            {detail.components.map((comp, i) => {
              const info = comp.kind === "MIVAU";
              const changed = Math.abs(comp.indexed - comp.original) >= 1;
              return (
                <li key={i} className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className={info ? "" : "text-[var(--foreground)]"}>
                      {info ? "Media de la zona (MIVAU)" : comp.label}
                    </span>
                    {comp.date && ` · ${monthYear(comp.date)}`}
                    {changed && !info && (
                      <span className="block">
                        {c(comp.original)} → {c(comp.indexed)}
                        {comp.trend && ` (${comp.trend})`}
                      </span>
                    )}
                    {comp.assumption && !info && <span className="block">{comp.assumption}</span>}
                    {info && (
                      <span className="block">{comp.label} · informativo, no entra en la media</span>
                    )}
                  </span>
                  <span className="tabular-nums shrink-0 text-right">
                    {c(comp.indexed)}
                    <span className="block">{info ? "—" : `${Math.round(comp.share * 100)} %`}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}
