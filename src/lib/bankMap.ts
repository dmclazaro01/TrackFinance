import crypto from "node:crypto";

// Traducción de un movimiento bancario (Enable Banking) a un movimiento de la app.
// Sin dependencias del servidor para poder probarla con `npm test`.

export type RawBankTx = {
  entry_reference?: string | null;
  transaction_id?: string | null;
  transaction_amount: { amount: string; currency: string };
  credit_debit_indicator: "CRDT" | "DBIT";
  status?: string;
  booking_date?: string | null;
  value_date?: string | null;
  transaction_date?: string | null;
  remittance_information?: string[] | null;
  creditor?: { name?: string | null } | null;
  debtor?: { name?: string | null } | null;
  note?: string | null;
};

export type MappedTx = {
  externalId: string;
  type: "INCOME" | "EXPENSE";
  kind: string;
  amount: number;
  currency: string;
  date: Date;
  description: string | null;
};

export type RawBankBalance = {
  name?: string | null;
  balance_type?: string | null;
  balance_amount: { amount: string; currency: string };
  credit_debit_indicator?: "CRDT" | "DBIT" | null;
};

/** Orden de preferencia: saldo contabilizado primero (no incluye pendientes). */
const BALANCE_PREFERENCE = ["ITBD", "CLBD", "XPCD", "ITAV", "CLAV", "OPBD", "OPAV"];

/** Elige el saldo del banco que mejor representa «lo que tengo ahora» en la moneda dada. */
export function pickBalance(balances: RawBankBalance[], currency: string): number | null {
  const ok = balances.filter((b) => b.balance_amount?.currency === currency && Number.isFinite(Number(b.balance_amount.amount)));
  if (ok.length === 0) return null;
  const rank = (b: RawBankBalance) => {
    const i = BALANCE_PREFERENCE.indexOf(b.balance_type ?? "");
    return i === -1 ? BALANCE_PREFERENCE.length : i;
  };
  const best = [...ok].sort((a, b) => rank(a) - rank(b))[0];
  const value = Number(best.balance_amount.amount);
  // Algunos bancos mandan el importe en positivo y marcan el signo aparte.
  return best.credit_debit_indicator === "DBIT" ? -Math.abs(value) : value;
}

/** Texto legible: la contraparte y el concepto, sin repeticiones. */
function describe(t: RawBankTx): string | null {
  const who = (t.credit_debit_indicator === "CRDT" ? t.debtor?.name : t.creditor?.name)?.trim();
  const memo = [...(t.remittance_information ?? []), t.note ?? ""].map((s) => s.trim()).filter(Boolean).join(" · ");
  const parts = [who, memo].filter((s): s is string => Boolean(s));
  const text = parts.filter((p, i) => parts.indexOf(p) === i).join(" — ");
  return text ? text.slice(0, 160) : null;
}

/**
 * `accountKey` identifica la cuenta de forma estable entre sesiones (IBAN, o el
 * nombre si no hay IBAN): el `uid` de Enable Banking cambia al reautorizar.
 * Devuelve null para movimientos pendientes o sin importe/fecha válidos.
 */
export function mapBankTransaction(
  t: RawBankTx,
  accountKey: string,
  opts: { includePending?: boolean } = {},
): MappedTx | null {
  // Pendiente: aún puede cambiar. Solo se admite para marcar lo que ya existía.
  if (t.status && t.status !== "BOOK" && !opts.includePending) return null;
  const amount = Math.abs(Number(t.transaction_amount?.amount));
  if (!Number.isFinite(amount) || amount === 0) return null;
  const rawDate = t.booking_date ?? t.value_date ?? t.transaction_date;
  const date = rawDate ? new Date(`${rawDate}T12:00:00Z`) : null;
  if (!date || Number.isNaN(date.getTime())) return null;

  const type = t.credit_debit_indicator === "CRDT" ? "INCOME" : "EXPENSE";
  const description = describe(t);
  const ref = t.entry_reference || t.transaction_id;
  const externalId = ref
    ? `eb:${accountKey}:${ref}`
    : "eb:" +
      accountKey +
      ":h:" +
      crypto
        .createHash("sha1")
        .update([rawDate, t.credit_debit_indicator, amount.toFixed(2), description ?? ""].join("|"))
        .digest("hex")
        .slice(0, 20);

  return {
    externalId,
    type,
    kind: type === "INCOME" ? "Ingresos" : "Gastos variables",
    amount,
    currency: t.transaction_amount.currency || "EUR",
    date,
    description,
  };
}

// ── Movimientos que la app ya gestiona sola (se ignoran al leer del banco) ──
//
// La nómina (final/inicio de mes) la crea la app automáticamente con el reparto de
// la nómina, y los traspasos entre tus propias cuentas no son ni ingreso ni gasto.
// Si entraran desde el banco, saldrían duplicados. El saldo no se ve afectado:
// siempre sale del banco.

/** Final y comienzo de mes: del día 25 al 5. */
export function inMonthBoundary(date: Date): boolean {
  const d = date.getUTCDate();
  return d >= 25 || d <= 5;
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/**
 * ¿El texto menciona al titular? Tolera mayúsculas, tildes y los textos de banco
 * con caracteres perdidos («L zaro» por «Lázaro»). Exige al menos dos palabras
 * del nombre: con una sola sería demasiado fácil acertar por casualidad.
 */
export function mentionsOwner(text: string | null, ownName: string | null): boolean {
  if (!text || !ownName) return false;
  const tokens = fold(ownName)
    .split(/[^a-z]+/)
    .filter((t) => t.length >= 3);
  if (tokens.length < 2) return false;
  const words = fold(text)
    .split(/[^a-z]+/)
    .filter(Boolean);
  const candidates = new Set<string>(words);
  for (let i = 0; i < words.length - 1; i++) candidates.add(words[i] + words[i + 1]); // «l» + «zaro»
  return tokens.every((t) => [...candidates].some((c) => c.length >= 3 && distance(c, t) <= 1));
}

export type IgnoreContext = {
  ownName: string | null;
  /** Nómina neta mensual del perfil (0 si no hay). */
  netMonthly: number;
  /** ¿Es esta la cuenta donde cae la nómina? */
  isSalaryAccount: boolean;
  /** Palabras que identifican gastos fijos que la app ya cuenta sola (seguros, comunidad…). */
  fixedKeywords?: string[];
  /** ¿Hay hipoteca o deudas registradas? Entonces sus cuotas tampoco se importan. */
  hasLoan?: boolean;
};

/** Palabras demasiado genéricas para identificar un gasto fijo por sí solas. */
const GENERIC_WORDS = new Set([
  "seguro", "seguros", "recibo", "recibos", "pago", "cuota", "cuotas", "gasto", "gastos",
  "hipoteca", "prestamo", "deuda", "mensual", "anual", "contrato", "servicio", "servicios", "cuenta",
]);

/** Palabras distintivas (≥4 letras, sin tildes ni genéricas) de nombres y proveedores. */
export function keywordsFrom(...labels: (string | null | undefined)[]): string[] {
  const out = new Set<string>();
  for (const label of labels) {
    if (!label) continue;
    for (const w of fold(label).split(/[^a-z0-9]+/)) {
      if (w.length >= 3 && !GENERIC_WORDS.has(w) && !/^\d+$/.test(w)) out.add(w);
    }
  }
  return [...out];
}

const LOAN_TEXT = /pr[eé]stamo|hipoteca|amortizaci[oó]n/i;

/** Motivo por el que un movimiento no se importa, o null si se importa. */
export function ignoreReason(m: MappedTx, ctx: IgnoreContext): "traspaso" | "nomina" | "fijo" | null {
  // Gastos fijos que la app ya cuenta (seguros, comunidad, hipoteca…): en cualquier fecha.
  if (m.type === "EXPENSE" && m.description) {
    if (ctx.hasLoan && LOAN_TEXT.test(m.description)) return "fijo";
    if (ctx.fixedKeywords?.length) {
      const words = new Set(fold(m.description).split(/[^a-z0-9]+/).filter(Boolean));
      if (ctx.fixedKeywords.some((k) => words.has(k))) return "fijo";
    }
  }
  // Traspaso entre tus cuentas: en cualquier fecha. Cuenta dos veces (gasto en una
  // cuenta e ingreso en la otra) y no cambia lo que tienes; el saldo sale del banco.
  if (mentionsOwner(m.description, ctx.ownName)) return "traspaso";
  // La nómina solo se reconoce en la ventana de final/inicio de mes.
  if (!inMonthBoundary(m.date)) return null;
  if (m.type === "INCOME") {
    if (m.description && /n[oó]mina|salario|payroll/i.test(m.description)) return "nomina";
    if (ctx.isSalaryAccount && ctx.netMonthly > 0 && Math.abs(m.amount - ctx.netMonthly) / ctx.netMonthly <= 0.12) return "nomina";
  }
  return null;
}
