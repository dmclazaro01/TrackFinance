import { activeDcaPause, fmtCurrency, type EnrichedHolding } from "@/lib/calc";

const monthShort = (iso: string) =>
  new Date(iso).toLocaleDateString("es-ES", { month: "short", year: "2-digit" });

/** Etiqueta del plan DCA de una posición: importe, lo aportado y si está en pausa. */
export function DcaBadge({
  h,
  c,
  className = "",
}: {
  h: EnrichedHolding;
  c: (v: number) => string;
  className?: string;
}) {
  const pause = activeDcaPause(h.dcaPauses);
  const paused = !!pause && new Date(pause.from) <= new Date();
  const scheduled = !!pause && !paused;

  return (
    <div className={`text-xs inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      <span
        className={`border border-[var(--border)] rounded-full px-2 py-0.5 ${
          paused ? "text-muted" : "text-[var(--accent)]"
        }`}
        title={paused ? `En pausa desde ${monthShort(pause!.from)}` : undefined}
      >
        {paused ? "DCA en pausa" : `DCA ${fmtCurrency(h.dcaAmount, h.currency)}/mes`}
      </span>
      <span className="text-muted">
        aportado {c(h.dcaInvested)} · {h.dcaContributions} aport.
        {scheduled && ` · se pausa en ${monthShort(pause!.from)}`}
      </span>
    </div>
  );
}
