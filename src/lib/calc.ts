import type { Quote } from "./finance";
import type { AppraisalDetail, RefKind } from "./valuationBlend";

// ── Input shapes (mirror Prisma models, but plain & serializable) ──

export type HoldingInput = {
  id: string;
  type: string;
  name: string;
  symbol: string;
  isin: string | null;
  currency: string;
  quantity: number;
  avgBuyPrice: number;
  dcaAmount: number;
  dcaStartDate: string | null;
  /** Periodos en los que el DCA estuvo/está en pausa (ver `DcaPause`). */
  dcaPauses: DcaPause[];
};

/** Pausa temporal de un DCA: se omiten las aportaciones con fecha en
 *  [from, to). `to = null` → pausa abierta (vigente hasta que se reactive).
 *  Las pausas pasadas se conservan para que lo ya aportado no cambie. */
export type DcaPause = { from: string; to: string | null };

/** Lee el JSON guardado en BD (`Holding.dcaPauses`), descartando entradas mal formadas. */
export function toDcaPauses(v: unknown): DcaPause[] {
  if (!Array.isArray(v)) return [];
  const ok = (x: unknown) => typeof x === "string" && !Number.isNaN(new Date(x).getTime());
  return v.flatMap((p) => {
    const o = p as { from?: unknown; to?: unknown };
    if (!o || !ok(o.from) || !(o.to == null || ok(o.to))) return [];
    return [{ from: o.from as string, to: (o.to as string | null | undefined) ?? null }];
  });
}

export function activeDcaPause(pauses: DcaPause[] | null | undefined): DcaPause | null {
  return (pauses ?? []).find((p) => p.to == null) ?? null;
}

/** A holding whose DCA plan has already been resolved server-side. */
export type HoldingWithDca = HoldingInput & {
  effectiveQuantity: number;
  effectiveAvgBuyPrice: number;
  dcaInvested: number;
  dcaContributions: number;
  dcaNextDate: string | null;
};

export type PropertyInput = {
  id: string;
  name: string;
  currentValue: number;
  purchaseValue: number;
  purchaseDate: string | null;
  hasMortgage: boolean;
  mortgageBalance: number;
  mortgageTin: number;
  mortgageMonths: number;
  mortgageStartDate: string | null; // desde qué mes se cobra la cuota (null = siempre)
  mortgageAccountId: string | null;
  // Online appraisal (Catastro × zonal €/m²)
  cadastralRef: string | null;
  address: string | null;
  province: string | null;
  surfaceM2: number | null;
  autoValuation: boolean;
  appraisedValue: number | null;
  appraisedAt: string | null;
  appraisalSource: string | null; // cómo se calculó appraisedValue
  appraisalDetail: AppraisalDetail | null; // desglose de la media ponderada
  references: PropertyReferenceInput[];
};

export type PropertyReferenceInput = {
  id: string;
  kind: RefKind;
  label: string | null;
  value: number;
  pricePerM2: number | null;
  date: string;
};

/** Effective value: the online appraisal when enabled, else the manual value. */
export function propertyValue(p: PropertyInput): number {
  if (p.autoValuation && p.appraisedValue != null) return p.appraisedValue;
  return p.currentValue;
}

export type CashInput = {
  id: string;
  name: string;
  balance: number;
  currency: string;
  apr: number; // annual nominal rate; capitalised monthly
  cashbackPercent: number; // % cashback on card spending
  updatedAt: string; // anchor for interest accrual (resets when you edit it)
};

export const TX_KINDS = [
  "Ingresos",
  "Gastos fijos",
  "Gastos variables",
  "Inversiones",
] as const;

/** Movimiento de tipo venta de una inversión: entra dinero en una cuenta
 *  (type INCOME → suma al saldo de la cuenta), pero NO es ingreso recurrente ni
 *  gasto: es una conversión activo→efectivo. Por eso se excluye de las métricas
 *  de flujo mensual (ingresos/gastos/inversiones/neto) aunque sí aparezca en el
 *  listado de movimientos y mueva el saldo de la cuenta. Kind reservado: lo crea
 *  la acción `sellHolding`, no el alta manual (no está en TX_KINDS). */
export const SALE_KIND = "Venta";

/** Aportación a inversiones (fondos, ETFs, etc.) — no es un gasto.
 *  Cualquier fila de gasto (`type === "EXPENSE"`) que NO sea una inversión
 *  se considera gasto por defecto (catch-all), igual que el comportamiento
 *  original: nunca se descarta silenciosamente un importe por tener un
 *  `kind` legacy/inesperado (p. ej. `null`). */
export function isInvestmentKind(kind: string | null): boolean {
  return kind === "Inversiones";
}

/**
 * "YYYY-MM-DD" en el calendario LOCAL de una fecha (Date o ISO string).
 * Úsalo para prellenar `<input type="date">`, claves de fecha y meses —
 * nunca `date.toISOString().slice(0, N)`. Los `DateTime` de Prisma se
 * guardan/leen como timestamp naive; el driver escribe con los componentes
 * UTC y lee reinterpretándolos como locales, así que sólo los componentes
 * *locales* del `Date` resultante coinciden con la fecha que introdujo el
 * usuario. `.toISOString()` (siempre UTC) puede mostrar el día anterior en
 * zonas horarias adelantadas a UTC (España, CET/CEST) — ese fue justo el bug:
 * una hipoteca con inicio "01/09" se contaba desde agosto por este motivo.
 */
export function localDateKey(input: string | Date): string {
  const d = typeof input === "string" ? new Date(input) : input;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** "YYYY-MM" (calendario local) de una fecha ISO. Compartido entre
 *  MonthlyView e HistoryOverview para agrupar transacciones por mes. */
export function monthKey(iso: string): string {
  return localDateKey(iso).slice(0, 7);
}

/** Importe de costes fijos recurrentes (seguros + hipotecas + deudas) que toca
 *  pagar en un mes concreto. Se omite un recurrente si ese mes ya existe un
 *  movimiento que lo refleje (por descripción/categoría o por importe), para
 *  no contarlo dos veces si el usuario lo apunta también a mano. */
export function recurringDueForMonth(args: {
  month: string;
  transactions: TransactionInput[];
  insurances: InsuranceInput[];
  properties: PropertyInput[];
  debts?: DebtInput[];
  /** Si se indica, sólo cuenta los recurrentes cuya cuenta de pago sea ésta
   *  (uso: proyectar el efecto de un recurrente en el saldo de su cuenta). */
  accountId?: string;
}): number {
  const { month, transactions, insurances, properties, debts = [], accountId } = args;

  const monthTxs = transactions.filter((t) => monthKey(t.date) === month);
  // Sólo los gastos pueden tapar un recurrente: un ingreso con el mismo
  // importe nunca debe anular el cargo previsto.
  const matches = (keywords: string[], amount: number) =>
    monthTxs.some((t) => {
      if (t.type !== "EXPENSE") return false;
      const hay = `${t.category ?? ""} ${t.description ?? ""}`.toLowerCase();
      if (keywords.some((k) => k && hay.includes(k.toLowerCase()))) return true;
      return Math.abs(t.amount - amount) < 0.01;
    });

  const curM = Number(month.slice(5, 7));
  const activeFrom = (startDate: string | null) => startDate == null || month >= monthKey(startDate);
  let total = 0;

  for (const ins of insurances) {
    if (accountId !== undefined && ins.accountId !== accountId) continue;
    const due = ins.premium;
    if (due <= 0) continue;
    let isDue = false;
    if (ins.frequency === "MONTHLY") {
      isDue = activeFrom(ins.startDate);
    } else if (ins.renewalDate) {
      const renewM = new Date(ins.renewalDate).getMonth() + 1;
      if (ins.frequency === "ANNUAL") isDue = curM === renewM && activeFrom(ins.startDate);
      else if (ins.frequency === "QUARTERLY") isDue = (curM - renewM) % 3 === 0 && activeFrom(ins.startDate);
    }
    if (!isDue) continue;
    if (matches([ins.name, ins.provider ?? ""], due)) continue;
    total += due;
  }

  for (const prop of properties) {
    if (accountId !== undefined && prop.mortgageAccountId !== accountId) continue;
    if (!prop.hasMortgage || prop.mortgageBalance <= 0 || prop.mortgageMonths <= 0) continue;
    if (!activeFrom(prop.mortgageStartDate)) continue;
    // La hipoteca deja de cargarse cuando se agotan las cuotas.
    if (prop.mortgageStartDate) {
      const elapsed = paymentsElapsed(monthKey(prop.mortgageStartDate), month);
      if (prop.mortgageMonths - elapsed <= 0) continue;
    }
    const due = monthlyPayment(prop.mortgageBalance, prop.mortgageTin, prop.mortgageMonths);
    if (due <= 0) continue;
    if (matches(["hipoteca", "mortgage", prop.name], due)) continue;
    total += due;
  }

  for (const d of debts) {
    if (accountId !== undefined && d.accountId !== accountId) continue;
    if (d.balance <= 0 || d.months <= 0) continue;
    if (d.startDate) {
      if (month < monthKey(d.startDate)) continue; // aún no arranca
      const elapsed = paymentsElapsed(monthKey(d.startDate), month);
      if (d.months - elapsed <= 0) continue; // ya amortizada
    }
    const due = monthlyPayment(d.balance, d.tin, d.months);
    if (due <= 0) continue;
    if (matches([d.name], due)) continue;
    total += due;
  }

  return total;
}

/** "YYYY-MM" desde `from` hasta `to`, ambos incluidos (orden cronológico). */
function monthsInRange(from: string, to: string): string[] {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  const out: string[] = [];
  let y = fy;
  let m = fm;
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/** Recurrentes por mes, para todos los meses presentes en las transacciones. */
export function recurringByMonth(args: {
  transactions: TransactionInput[];
  insurances: InsuranceInput[];
  properties: PropertyInput[];
  debts?: DebtInput[];
}): Map<string, number> {
  const { transactions, insurances, properties, debts } = args;
  const months = new Set(transactions.map((t) => monthKey(t.date)));
  const out = new Map<string, number>();
  for (const m of months) {
    out.set(m, recurringDueForMonth({ month: m, transactions, insurances, properties, debts }));
  }
  return out;
}

/** Fin de semana -> siguiente día hábil (fechas de aportación DCA). */
function dcaBusinessDay(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay(); // 0 = dom, 6 = sáb
  if (day === 6) d.setDate(d.getDate() + 2);
  else if (day === 0) d.setDate(d.getDate() + 1);
  return d;
}

/** Días considerados "mediados de mes": esos planes conservan su día (entrada
 *  intencionada a mitad de mes); el resto se normaliza al día 1. */
const DCA_MID_MONTH_LO = 10;
const DCA_MID_MONTH_HI = 20;

/**
 * Fechas de aportación de un plan DCA, desde el mes de inicio hasta hoy.
 * Modelo híbrido:
 *  - Planes configurados a MEDIADOS de mes (día 10–20): aportan en su propio día
 *    cada mes (no cuentan el mes en curso hasta que ese día llega).
 *  - El RESTO: aportan el día 1 de cada mes (cuentan desde el día 1, sin esperar
 *    a su día de aniversario — p. ej. uno configurado a fin de mes entra ya el 1).
 * Cada fecha se mueve a día hábil y se ancla a mediodía local (evita saltos de
 * mes por el desfase con UTC). Compartido por `dcaByMonth` (vista mensual) y
 * `computeDca` (valoración) -> las cifras cuadran.
 */
export function dcaContributionDates(
  startISO: string,
  now = new Date(),
  pauses: DcaPause[] = [],
): Date[] {
  const first = dcaFirstDate(startISO);
  if (!first) return [];
  const out: Date[] = [];
  const cursor = new Date(first);
  while (true) {
    const d = dcaBusinessDay(cursor);
    if (d > now) break; // aún no ha llegado ese día este mes
    if (!inDcaPause(d, pauses)) out.push(d);
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return out;
}

/** Primera fecha teórica del plan (antes de mover a día hábil). */
function dcaFirstDate(startISO: string): Date | null {
  const s = new Date(startISO);
  if (Number.isNaN(s.getTime())) return null;
  const startDay = s.getDate(); // día local elegido por el usuario
  const midMonth = startDay >= DCA_MID_MONTH_LO && startDay <= DCA_MID_MONTH_HI;
  const day = midMonth ? startDay : 1; // día de aportación dentro de cada mes
  return new Date(s.getFullYear(), s.getMonth(), day, 12, 0, 0);
}

function inDcaPause(d: Date, pauses: DcaPause[]): boolean {
  return pauses.some(
    (p) => d >= new Date(p.from) && (p.to == null || d < new Date(p.to)),
  );
}

/** Próxima aportación posterior a `now` (misma cadencia que
 *  `dcaContributionDates`), o null si una pausa abierta la cubre. */
export function dcaNextDate(
  startISO: string,
  now = new Date(),
  pauses: DcaPause[] = [],
): Date | null {
  const first = dcaFirstDate(startISO);
  if (!first) return null;
  const cursor = new Date(first);
  for (let i = 0; i < 1200; i++) {
    const d = dcaBusinessDay(cursor);
    if (d > now) {
      if (!inDcaPause(d, pauses)) return d;
      // Una pausa cerrada nunca cubre el futuro (se cierra con to = ahora):
      // si la cubre una abierta, no hay fecha hasta que se reactive.
      if (pauses.some((p) => p.to == null && d >= new Date(p.from))) return null;
    }
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return null;
}

/** Un plan DCA visto sólo para agrupar aportaciones (sin precios). */
export type DcaPlan = {
  dcaAmount: number;
  dcaStartDate: string | null;
  currency: string;
  dcaPauses?: DcaPause[];
};

/**
 * Aportaciones DCA acumuladas por mes (en moneda base), para todos los planes
 * activos. Derivado en vivo de los planes (no crea movimientos). El total entre
 * meses coincide con el coste DCA que `summarize` descuenta del efectivo, de
 * modo que no hay doble conteo en el patrimonio.
 */
export function dcaByMonth(
  plans: DcaPlan[],
  fx: Record<string, number>,
  now = new Date(),
): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of plans) {
    if (!(p.dcaAmount > 0) || !p.dcaStartDate) continue;
    const amt = conv(p.dcaAmount, p.currency, fx);
    for (const d of dcaContributionDates(p.dcaStartDate, now, p.dcaPauses ?? [])) {
      const k = monthKey(d.toISOString());
      out.set(k, (out.get(k) ?? 0) + amt);
    }
  }
  return out;
}

export type ImportResult = { imported: number; skipped: number; error?: string };

export type TransactionInput = {
  id: string;
  type: string; // INCOME | EXPENSE
  kind: string | null; // Ingresos | Gastos fijos | Gastos variables | Inversiones
  amount: number;
  currency: string;
  date: string;
  category: string | null;
  description: string | null;
  accountId: string | null;
  cashback: number;
  /** Cuándo se registró (ISO). Decide si un movimiento del mismo día en que se
   *  fijó el saldo de la cuenta ya va incluido en esa cifra. */
  createdAt?: string;
};

/** Whole months elapsed since an ISO date. */
export function completedMonths(fromISO: string): number {
  const from = new Date(fromISO);
  if (Number.isNaN(from.getTime())) return 0;
  const now = new Date();
  let m =
    (now.getFullYear() - from.getFullYear()) * 12 +
    (now.getMonth() - from.getMonth());
  if (now.getDate() < from.getDate()) m -= 1; // month not yet completed
  return Math.max(0, m);
}

/**
 * Net effect of logged transactions on an account since its balance was last
 * set (`updatedAt`): + income + cashback − expenses. Transactions dated before
 * the anchor are assumed already reflected in the entered balance.
 */
export function accountTxDelta(
  account: CashInput,
  transactions: TransactionInput[],
  insurances: InsuranceInput[] = [],
  properties: PropertyInput[] = [],
  debts: DebtInput[] = [],
  now: Date = new Date(),
): number {
  // El saldo introducido es el que el usuario ve en su banco en ese momento.
  //  · Movimientos de días anteriores al ancla: ya incluidos → no cuentan.
  //  · Movimientos del MISMO día: sólo cuentan si se registraron DESPUÉS de fijar
  //    el saldo (lo ya apuntado —o la nómina creada de madrugada— va incluido en
  //    la cifra que escribió el usuario; si no, se sumaría dos veces).
  //  · Movimientos de días posteriores: siempre cuentan.
  const setAt = new Date(account.updatedAt).getTime();
  const dayStart = new Date(account.updatedAt);
  dayStart.setHours(0, 0, 0, 0);
  const nextDay = new Date(dayStart);
  nextDay.setDate(nextDay.getDate() + 1);
  let delta = 0;
  for (const t of transactions) {
    if (t.accountId !== account.id) continue;
    const d = new Date(t.date);
    if (d < dayStart) continue;
    if (d < nextDay && t.createdAt && new Date(t.createdAt).getTime() <= setAt) continue;
    delta += (t.type === "INCOME" ? t.amount : -t.amount) + (t.cashback || 0);
  }

  // Seguros, deudas e hipotecas con esta cuenta como "se paga desde" también
  // descuentan el saldo proyectado, mes a mes — igual que si el usuario los
  // hubiera registrado a mano (recurringDueForMonth ya evita duplicar si sí
  // los registró). Se cobran el día 1 de cada mes: si el saldo se fijó ese
  // día o después, el cargo de ese mes ya va incluido y no se vuelve a restar.
  const anchorDay = localDateKey(account.updatedAt); // YYYY-MM-DD local
  const anchorMonth = anchorDay.slice(0, 7);
  const nowMonth = monthKey(now.toISOString());
  for (const m of monthsInRange(anchorMonth, nowMonth)) {
    const dueDay = `${m}-01`;
    if (dueDay <= anchorDay) continue;
    delta -= recurringDueForMonth({
      month: m,
      transactions,
      insurances,
      properties,
      debts,
      accountId: account.id,
    });
  }
  return delta;
}

/** Balance grown by monthly-capitalised interest since `updatedAt`, plus the
 *  net of logged transactions (`txDelta`). */
export function cashEffective(account: CashInput, txDelta = 0) {
  const r = account.apr / 100 / 12;
  const months = completedMonths(account.updatedAt);
  const withInterest =
    r > 0 && months > 0 ? account.balance * Math.pow(1 + r, months) : account.balance;
  const effectiveBalance = withInterest + txDelta;
  return {
    months,
    effectiveBalance,
    accrued: withInterest - account.balance, // interest only
    txDelta,
    monthlyGeneration: effectiveBalance * r, // what it will generate next month
  };
}

export type DebtInput = {
  id: string;
  name: string;
  balance: number;
  tin: number;
  months: number;
  startDate: string | null; // mes del primer cargo (null = no amortiza)
  accountId: string | null;
};

export type InsuranceInput = {
  id: string;
  name: string;
  type: string;
  provider: string | null;
  premium: number;
  frequency: string; // MONTHLY | QUARTERLY | ANNUAL
  coverage: number;
  currency: string;
  renewalDate: string | null;
  startDate: string | null; // alta: desde qué mes se cuenta (null = siempre)
  accountId: string | null;
};

/** Normalize a premium paid at a given frequency into a monthly figure. */
export function monthlyFromFrequency(amount: number, frequency: string): number {
  switch (frequency) {
    case "MONTHLY":
      return amount;
    case "QUARTERLY":
      return amount / 3;
    case "ANNUAL":
      return amount / 12;
    default:
      return amount;
  }
}

export type ProfileInput = {
  baseCurrency: string;
  grossSalary: number;
  netMonthly: number;
  monthlyExpenses: number;
  salaryAccountId: string | null; // main account — receives the leftover %
};

export type SalaryAllocationInput = {
  id: string;
  accountId: string;
  percent: number;
};

// ── Enriched output ──

export type EnrichedHolding = HoldingInput & {
  // `quantity` / `avgBuyPrice` here are the EFFECTIVE position (manual + DCA).
  baseQuantity: number; // manual quantity the user entered
  baseAvgBuyPrice: number; // manual avg buy price the user entered
  dcaInvested: number;
  dcaContributions: number;
  dcaNextDate: string | null;
  price: number | null;
  priceCurrency: string | null;
  live: boolean;
  marketValueBase: number;
  costBase: number;
  plBase: number;
  plPct: number;
  dayChangeBase: number;
  dayChangePct: number | null;
};

export type PortfolioSummary = {
  base: string;
  realEstate: number;
  investments: number;
  cash: number;
  grossAssets: number;
  mortgages: number;
  otherDebts: number;
  liabilities: number;
  netWorth: number;
  investmentCost: number;
  investmentPL: number;
  investmentPLPct: number;
  dayChange: number;
  monthlyIncome: number; // salary + cash remuneration
  cashInterestMonthly: number; // monthly remuneration from remunerated accounts
  monthlyOutflow: number; // expenses + debt/mortgage payments + insurance
  insuranceMonthly: number;
  monthlyNet: number;
  // Logged transactions for the current calendar month
  txMonth: {
    income: number;
    expenses: number;
    investments: number;
    dca: number; // parte de `investments` que proviene del DCA (aportación del mes)
    recurring: number;
    cashback: number;
    net: number;
  };
  allocation: { label: string; value: number }[];
};

/** Standard French amortization monthly payment. */
export function monthlyPayment(
  balance: number,
  annualRatePct: number,
  months: number,
): number {
  if (balance <= 0 || months <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return balance / months;
  const factor = Math.pow(1 + r, months);
  return (balance * r * factor) / (factor - 1);
}

/** Cuotas (cargo el día 1 de cada mes) ya vencidas entre el mes de inicio y
 *  `month`, ambos incluidos. 0 si el préstamo aún no ha arrancado. */
function paymentsElapsed(startMonth: string, month: string): number {
  return startMonth <= month ? monthsInRange(startMonth, month).length : 0;
}

/** French amortization: capital pendiente tras `paid` cuotas. */
export function amortizedBalance(
  balance: number,
  annualRatePct: number,
  months: number,
  paid: number,
): number {
  if (balance <= 0 || months <= 0) return 0;
  if (paid <= 0) return balance;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return Math.max(0, balance * (1 - paid / months));
  const growth = Math.pow(1 + r, paid);
  const payment = monthlyPayment(balance, annualRatePct, months);
  return Math.max(0, balance * growth - (payment * (growth - 1)) / r);
}

/**
 * Estado HOY de un préstamo francés (hipoteca o deuda): capital pendiente,
 * meses restantes y cuota. `balance`/`months` son los valores EN `startDate`
 * (primer cargo: día 1 de ese mes); sin `startDate` no se puede amortizar y
 * se devuelven tal cual.
 */
export function loanStatus(args: {
  balance: number;
  tin: number;
  months: number;
  startDate: string | null;
}): { balance: number; months: number; payment: number } {
  const { balance, tin, months, startDate } = args;
  if (balance <= 0 || months <= 0) return { balance: 0, months: 0, payment: 0 };
  const nowMonth = monthKey(new Date().toISOString());
  const paid = startDate ? paymentsElapsed(monthKey(startDate), nowMonth) : 0;
  const monthsLeft = Math.max(0, months - paid);
  return {
    balance: paid > 0 ? amortizedBalance(balance, tin, months, paid) : balance,
    months: monthsLeft,
    payment: monthsLeft > 0 ? monthlyPayment(balance, tin, months) : 0,
  };
}

/** Estado hoy de la hipoteca de una propiedad (amortizada desde su inicio). */
export function mortgageStatus(p: PropertyInput): {
  balance: number;
  months: number;
  payment: number;
} {
  if (!p.hasMortgage) return { balance: 0, months: 0, payment: 0 };
  return loanStatus({
    balance: p.mortgageBalance,
    tin: p.mortgageTin,
    months: p.mortgageMonths,
    startDate: p.mortgageStartDate,
  });
}

/** Estado hoy de una deuda (amortizada desde su inicio). */
export function debtStatus(d: DebtInput): {
  balance: number;
  months: number;
  payment: number;
} {
  return loanStatus({
    balance: d.balance,
    tin: d.tin,
    months: d.months,
    startDate: d.startDate,
  });
}

export type TransferDestInput =
  | { kind: "existing"; quantity: number; avgBuyPrice: number }
  | { kind: "new" };

export type TransferComputeInput = {
  mode: "eur" | "units";
  amount: number;
  /** Precio unitario el día de venta (origen). */
  priceFrom: number;
  /** Precio unitario el día de compra (destino). */
  priceTo: number;
  originQuantity: number;
  originAvgBuyPrice: number;
  dest: TransferDestInput;
};

export type TransferComputeResult =
  | {
      ok: true;
      unitsOut: number;
      valueMoved: number;
      unitsIn: number;
      origin: { quantity: number; avgBuyPrice: number };
      dest:
        | { kind: "existing"; quantity: number; avgBuyPrice: number }
        | { kind: "new"; quantity: number; avgBuyPrice: number };
    }
  | { ok: false; error: string };

/**
 * Pure math for a fund transfer. Max out = originQuantity (manual base only).
 * valueMoved = unitsOut × priceFrom (sale-day price).
 * unitsIn = valueMoved / priceTo (buy-day price) — captures market moves between dates.
 * Dest avg uses costIn = valueMoved.
 */
export function computeTransfer(input: TransferComputeInput): TransferComputeResult {
  const { mode, amount, priceFrom, priceTo, originQuantity, originAvgBuyPrice, dest } =
    input;

  if (!(amount > 0)) return { ok: false, error: "La cantidad debe ser mayor que 0." };
  if (!(priceFrom > 0) || !(priceTo > 0)) {
    return { ok: false, error: "Los precios deben ser mayores que 0." };
  }
  if (!(originQuantity > 0)) {
    return { ok: false, error: "El fondo origen no tiene participaciones manuales." };
  }

  const unitsOut = mode === "eur" ? amount / priceFrom : amount;
  if (!(unitsOut > 0)) return { ok: false, error: "La cantidad resultante es 0." };
  if (unitsOut > originQuantity + 1e-9) {
    return {
      ok: false,
      error: "No hay suficientes participaciones manuales en el origen.",
    };
  }

  const valueMoved = unitsOut * priceFrom;
  const unitsIn = valueMoved / priceTo;
  const originQty = originQuantity - unitsOut;

  if (dest.kind === "new") {
    return {
      ok: true,
      unitsOut,
      valueMoved,
      unitsIn,
      origin: { quantity: originQty, avgBuyPrice: originAvgBuyPrice },
      dest: { kind: "new", quantity: unitsIn, avgBuyPrice: priceTo },
    };
  }

  const destQty = dest.quantity + unitsIn;
  const destAvg =
    destQty > 0 ? (dest.quantity * dest.avgBuyPrice + valueMoved) / destQty : priceTo;

  return {
    ok: true,
    unitsOut,
    valueMoved,
    unitsIn,
    origin: { quantity: originQty, avgBuyPrice: originAvgBuyPrice },
    dest: { kind: "existing", quantity: destQty, avgBuyPrice: destAvg },
  };
}

// ── Aportación puntual a una posición existente ──────────

export type BuyComputeInput = {
  mode: "eur" | "units";
  amount: number; // € aportados (modo eur) o participaciones compradas (modo units)
  price: number; // precio de compra por participación (divisa del fondo)
  quantity: number; // participaciones manuales actuales (base; sin DCA)
  avgBuyPrice: number; // precio medio de compra actual
};

export type BuyComputeResult =
  | {
      ok: true;
      unitsIn: number; // participaciones compradas
      cost: number; // unitsIn × precio (lo que sale de la cuenta, en divisa del fondo)
      quantity: number; // participaciones manuales tras la compra
      avgBuyPrice: number; // nuevo precio medio ponderado
    }
  | { ok: false; error: string };

/** Suma una compra puntual a la posición manual: cantidad + comprada y precio
 *  medio ponderado por coste. No toca el DCA (se calcula aparte). */
export function computeBuy(input: BuyComputeInput): BuyComputeResult {
  const { mode, amount, price, quantity, avgBuyPrice } = input;
  if (!(amount > 0)) return { ok: false, error: "La cantidad debe ser mayor que 0." };
  if (!(price > 0)) return { ok: false, error: "El precio debe ser mayor que 0." };

  const unitsIn = mode === "eur" ? amount / price : amount;
  if (!(unitsIn > 0)) return { ok: false, error: "La cantidad resultante es 0." };

  const cost = unitsIn * price;
  const newQty = quantity + unitsIn;
  const newAvg = quantity > 0 ? (quantity * avgBuyPrice + cost) / newQty : price;
  return { ok: true, unitsIn, cost, quantity: newQty, avgBuyPrice: newAvg };
}

// ── Venta de una posición ────────────────────────────────

export type SaleComputeInput = {
  mode: "eur" | "units";
  amount: number;
  price: number; // precio de venta por unidad (en la divisa del fondo)
  quantity: number; // participaciones manuales disponibles (base)
  avgBuyPrice: number; // precio medio de compra (divisa del fondo)
  commission: number; // comisión de venta (divisa del fondo)
};

export type SaleComputeResult =
  | {
      ok: true;
      unitsOut: number; // participaciones vendidas
      gross: number; // unitsOut × precio
      net: number; // gross − comisión (lo que entra en efectivo)
      realizedPL: number; // net − unitsOut × precio medio (ganancia/pérdida realizada)
      remainingQty: number; // participaciones manuales que quedan
    }
  | { ok: false; error: string };

/**
 * Matemática pura de una venta (parcial o total). Solo toca participaciones
 * MANUALES (`quantity`); el DCA acumulado se calcula aparte y no se vende aquí.
 * `net` = importe que entra en efectivo; `realizedPL` = ganancia/pérdida
 * realizada frente al coste medio, ya descontada la comisión.
 */
export function computeSale(input: SaleComputeInput): SaleComputeResult {
  const { mode, amount, price, quantity, avgBuyPrice, commission } = input;

  if (!(amount > 0)) return { ok: false, error: "La cantidad debe ser mayor que 0." };
  if (!(price > 0)) return { ok: false, error: "El precio de venta debe ser mayor que 0." };
  if (!(quantity > 0)) {
    return { ok: false, error: "No hay participaciones manuales para vender." };
  }
  if (commission < 0) return { ok: false, error: "La comisión no puede ser negativa." };

  const raw = mode === "eur" ? amount / price : amount;
  if (!(raw > 0)) return { ok: false, error: "La cantidad resultante es 0." };
  if (raw > quantity + 1e-9) {
    return { ok: false, error: "No hay suficientes participaciones manuales." };
  }

  const unitsOut = Math.min(raw, quantity); // clamp: evita restos negativos por redondeo
  const gross = unitsOut * price;
  const net = gross - commission;
  const realizedPL = net - unitsOut * avgBuyPrice;
  const remainingQty = Math.max(0, quantity - unitsOut);

  return { ok: true, unitsOut, gross, net, realizedPL, remainingQty };
}

function conv(amount: number, currency: string, fx: Record<string, number>): number {
  const rate = fx[currency.toUpperCase()] ?? 1;
  return amount * rate;
}

export function enrichHoldings(
  holdings: HoldingWithDca[],
  quotes: Record<string, Quote>,
  fx: Record<string, number>,
): EnrichedHolding[] {
  return holdings.map((h) => {
    const q = quotes[h.symbol.toUpperCase()];
    const price = q?.price ?? null;
    const priceCurrency = q?.currency ?? h.currency;
    const live = price != null;

    // Effective position = manual entry + accrued DCA contributions.
    const qty = h.effectiveQuantity;
    const avg = h.effectiveAvgBuyPrice;

    // Market value in the quote's currency → base.
    const rawValue = live ? price! * qty : avg * qty;
    const valueCurrency = live ? priceCurrency : h.currency;
    const marketValueBase = conv(rawValue, valueCurrency, fx);

    // Cost basis is in the holding's declared currency.
    const costBase = conv(avg * qty, h.currency, fx);

    const plBase = marketValueBase - costBase;
    const plPct = costBase > 0 ? (plBase / costBase) * 100 : 0;

    const dayChangePerUnit = q?.change ?? 0;
    const dayChangeBase = live
      ? conv(dayChangePerUnit * qty, priceCurrency, fx)
      : 0;

    return {
      ...h,
      quantity: qty,
      avgBuyPrice: avg,
      baseQuantity: h.quantity,
      baseAvgBuyPrice: h.avgBuyPrice,
      dcaInvested: h.dcaInvested,
      dcaContributions: h.dcaContributions,
      dcaNextDate: h.dcaNextDate,
      price,
      priceCurrency,
      live,
      marketValueBase,
      costBase,
      plBase,
      plPct,
      dayChangeBase,
      dayChangePct: q?.changePercent ?? null,
    };
  });
}

export function summarize(args: {
  profile: ProfileInput;
  properties: PropertyInput[];
  holdings: EnrichedHolding[];
  cash: CashInput[];
  debts: DebtInput[];
  insurances: InsuranceInput[];
  transactions: TransactionInput[];
  fx: Record<string, number>;
}): PortfolioSummary {
  const { profile, properties, holdings, cash, debts, insurances, transactions, fx } =
    args;
  const base = profile.baseCurrency;

  const realEstate = properties.reduce((s, p) => s + propertyValue(p), 0);
  // Pasivos al día: capital pendiente ya amortizado (no el valor de origen).
  const mortgages = properties.reduce((s, p) => s + mortgageStatus(p).balance, 0);
  const investments = holdings.reduce((s, h) => s + h.marketValueBase, 0);
  const investmentCost = holdings.reduce((s, h) => s + h.costBase, 0);
  const investmentPL = investments - investmentCost;
  const dayChange = holdings.reduce((s, h) => s + h.dayChangeBase, 0);
  // Remunerated accounts capitalise interest; logged transactions move the
  // balance too (income/cashback add, expenses subtract).
  const cashAccountsTotal = cash.reduce(
    (s, c) =>
      s +
      conv(
        cashEffective(c, accountTxDelta(c, transactions, insurances, properties, debts))
          .effectiveBalance,
        c.currency,
        fx,
      ),
    0,
  );
  // Las aportaciones DCA ya suman al valor de inversión (effectiveQuantity), pero
  // ese capital salió del efectivo y nunca se registró como movimiento. Se
  // descuenta del efectivo agregado para no contar dos veces el mismo dinero en
  // el patrimonio neto (modelo "global": no se imputa a una cuenta concreta).
  const dcaInvestedBase = holdings.reduce(
    (s, h) => s + conv(h.dcaInvested, h.currency, fx),
    0,
  );
  const cashTotal = cashAccountsTotal - dcaInvestedBase;
  const cashInterestMonthly = cash.reduce(
    (s, c) =>
      s +
      conv(
        cashEffective(c, accountTxDelta(c, transactions, insurances, properties, debts))
          .monthlyGeneration,
        c.currency,
        fx,
      ),
    0,
  );
  const otherDebts = debts.reduce((s, d) => s + debtStatus(d).balance, 0);

  const grossAssets = realEstate + investments + cashTotal;
  const liabilities = mortgages + otherDebts;
  const netWorth = grossAssets - liabilities;

  const mortgagePayments = properties.reduce((s, p) => s + mortgageStatus(p).payment, 0);
  const debtPayments = debts.reduce((s, d) => s + debtStatus(d).payment, 0);
  const insuranceMonthly = insurances.reduce(
    (s, i) => s + conv(monthlyFromFrequency(i.premium, i.frequency), i.currency, fx),
    0,
  );

  // Interest is capitalised into the cash balance (net worth), so it is NOT
  // added to income here to avoid double-counting.
  const monthlyIncome = profile.netMonthly;
  const monthlyOutflow =
    profile.monthlyExpenses + mortgagePayments + debtPayments + insuranceMonthly;

  // Logged transactions for the current calendar month.
  const now = new Date();
  let txIncome = 0;
  let txExpenses = 0;
  let txInvestments = 0;
  let txCashback = 0;
  for (const t of transactions) {
    const d = new Date(t.date);
    if (d.getFullYear() !== now.getFullYear() || d.getMonth() !== now.getMonth()) continue;
    // Las ventas son conversión activo→efectivo: ya suman al saldo de la cuenta
    // (vía accountTxDelta), pero no cuentan como ingreso/gasto del mes.
    if (t.kind === SALE_KIND) continue;
    if (t.type === "INCOME") txIncome += conv(t.amount, t.currency, fx);
    else if (isInvestmentKind(t.kind)) txInvestments += conv(t.amount, t.currency, fx);
    else txExpenses += conv(t.amount, t.currency, fx);
    txCashback += conv(t.cashback, t.currency, fx);
  }

  // DCA del mes en curso: aportación derivada de los planes (no es una
  // Transaction). Se muestra como inversión del mes; el total entre meses cuadra
  // con el efectivo ya descontado del patrimonio, así que no hay doble conteo.
  const dcaThisMonth = dcaByMonth(holdings, fx, now).get(monthKey(now.toISOString())) ?? 0;
  txInvestments += dcaThisMonth;

  // Costes fijos recurrentes del mes (seguros + hipotecas + deudas), sin
  // duplicar los que ya estén registrados como movimiento.
  const recurringThisMonth = recurringDueForMonth({
    month: monthKey(now.toISOString()),
    transactions,
    insurances,
    properties,
    debts,
  });
  txExpenses += recurringThisMonth;

  const txMonth = {
    income: txIncome,
    expenses: txExpenses,
    investments: txInvestments,
    dca: dcaThisMonth,
    recurring: recurringThisMonth,
    cashback: txCashback,
    // El DCA es dinero que sale a inversión: resta del neto del mes.
    net: txIncome + txCashback - txExpenses - dcaThisMonth,
  };

  return {
    base,
    realEstate,
    investments,
    cash: cashTotal,
    grossAssets,
    mortgages,
    otherDebts,
    liabilities,
    netWorth,
    investmentCost,
    investmentPL,
    investmentPLPct: investmentCost > 0 ? (investmentPL / investmentCost) * 100 : 0,
    dayChange,
    monthlyIncome,
    cashInterestMonthly,
    monthlyOutflow,
    insuranceMonthly,
    monthlyNet: monthlyIncome - monthlyOutflow,
    txMonth,
    allocation: [
      { label: "Inmuebles", value: realEstate },
      { label: "Inversiones", value: investments },
      { label: "Efectivo", value: cashTotal },
    ].filter((a) => a.value > 0),
  };
}

/** Format a number as currency in the given ISO code. */
export function fmtCurrency(value: number, currency = "EUR"): string {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value || 0);
}

export function fmtPct(value: number | null): string {
  if (value == null || Number.isNaN(value)) return "—";
  const sign = value > 0 ? "+" : "";
  // Coma decimal, como el resto de importes de la interfaz en español.
  return `${sign}${value.toFixed(2).replace(".", ",")}%`;
}
