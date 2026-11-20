/** Importes redondeados a euros enteros: para agregados (patrimonio, balance,
 *  valor de una posición, saldos). Los apuntes individuales (movimientos, cuotas,
 *  primas) siguen en `fmtCurrency`, con céntimos, porque ahí importan. */
export function eur0(value: number, currency = "EUR"): string {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
    // El formato español no agrupa los miles de 4 cifras ("7681"): sin esto,
    // 7.681 € y 145.130 € se verían con reglas distintas en la misma columna.
    useGrouping: "always",
  }).format(Number.isFinite(value) ? value : 0);
}

/** Apuntes individuales (movimientos, cuotas, primas): céntimos, y miles
 *  agrupados también en 4 cifras (el formato español no lo hace por defecto). */
export function eur2(value: number, currency = "EUR"): string {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: "always",
  }).format(Number.isFinite(value) ? value : 0);
}

/** Última foto de patrimonio anterior al mes en curso (para «desde el 31 oct»). */
export function monthBaseFrom(
  snaps: { day: string; netWorth: number }[],
  now = new Date(),
): { day: string; netWorth: number } | null {
  const first = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  const prev = [...snaps].filter((s) => s.day < first).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  return prev ? { day: prev.day, netWorth: prev.netWorth } : null;
}

