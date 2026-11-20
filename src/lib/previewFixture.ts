// Datos de EJEMPLO para las vistas previas de diseño (/preview/*). Son
// sintéticos: no proceden de ninguna cuenta real. Las cifras derivadas salen de
// las mismas funciones de cálculo que usa la app, para que sean coherentes.
import {
  enrichHoldings,
  summarize,
  type CashInput,
  type HoldingWithDca,
  type InsuranceInput,
  type PropertyInput,
  type TransactionInput,
} from "@/lib/calc";
import { blendValuation } from "@/lib/valuationBlend";
import type { Quote } from "@/lib/finance";
import type { PortfolioSnapshot } from "@/lib/portfolio";

const iso = (d: Date) => d.toISOString();
const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86_400_000));

export function buildPreviewSnapshot(): PortfolioSnapshot {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 8);
  const fx = { EUR: 1, USD: 0.92 };

  const h = (o: Partial<HoldingWithDca> & Pick<HoldingWithDca, "id" | "name" | "symbol" | "quantity" | "avgBuyPrice">): HoldingWithDca => ({
    type: "FUND",
    isin: null,
    currency: "EUR",
    dcaAmount: 0,
    dcaStartDate: null,
    dcaPauses: [],
    effectiveQuantity: o.quantity,
    effectiveAvgBuyPrice: o.avgBuyPrice,
    dcaInvested: 0,
    dcaContributions: 0,
    dcaNextDate: null,
    ...o,
  });
  const holdingsIn: HoldingWithDca[] = [
    h({ id: "h1", name: "Fondo Indexado Mundial (ejemplo)", symbol: "EJ-MUNDIAL", isin: "XX0000000001", quantity: 160, avgBuyPrice: 12.62, dcaAmount: 100, dcaStartDate: daysAgo(70), effectiveQuantity: 177.5, effectiveAvgBuyPrice: 12.75, dcaInvested: 300, dcaContributions: 3 }),
    h({ id: "h2", name: "Fondo Indexado EE. UU. (ejemplo)", symbol: "EJ-EEUU", isin: "XX0000000002", quantity: 100, avgBuyPrice: 15.03, dcaAmount: 20, dcaStartDate: daysAgo(70), effectiveQuantity: 113.5, effectiveAvgBuyPrice: 15.14, dcaInvested: 60, dcaContributions: 3 }),
    h({ id: "h3", name: "Fondo Indexado Emergentes (ejemplo)", symbol: "EJ-EMERG", isin: "XX0000000003", quantity: 80, avgBuyPrice: 13.4, dcaAmount: 40, dcaStartDate: daysAgo(70), dcaPauses: [{ from: iso(monthStart), to: null }], effectiveQuantity: 91.4, effectiveAvgBuyPrice: 13.46, dcaInvested: 80, dcaContributions: 2 }),
    h({ id: "h4", name: "Fondo de Metales (ejemplo)", symbol: "EJ-METAL", isin: "XX0000000004", quantity: 3.4056, avgBuyPrice: 244.96, effectiveQuantity: 3.4056 }),
    h({ id: "h5", name: "Fondo Tecnología (ejemplo)", symbol: "EJ-TECNO", isin: "XX0000000005", currency: "USD", quantity: 15.5788, avgBuyPrice: 35.52, effectiveQuantity: 15.5788 }),
    h({ id: "h6", name: "Acción Ejemplo S. A.", type: "STOCK", symbol: "EJ-ACCION", currency: "USD", quantity: 2.474, avgBuyPrice: 160, effectiveQuantity: 2.474 }),
  ];
  const q = (symbol: string, price: number, currency = "EUR", changePct = 0.4): Quote => ({
    symbol, name: symbol, price, currency, previousClose: price / (1 + changePct / 100), change: price - price / (1 + changePct / 100), changePercent: changePct, marketState: "REGULAR",
  });
  const quotes: Record<string, Quote> = {
    "EJ-MUNDIAL": q("EJ-MUNDIAL", 14.15, "EUR", 0.3),
    "EJ-EEUU": q("EJ-EEUU", 16.6, "EUR", 0.5),
    "EJ-EMERG": q("EJ-EMERG", 14.13, "EUR", -0.2),
    "EJ-TECNO": q("EJ-TECNO", 47.23, "USD", 0.9),
    "EJ-ACCION": q("EJ-ACCION", 212.17, "USD", 1.1),
    // EJ-METAL sin cotización: queda valorado a precio de coste y marcado como desfasado.
  };
  const holdings = enrichHoldings(holdingsIn, quotes, fx);

  const profile = { baseCurrency: "EUR", grossSalary: 31500, netMonthly: 1658, monthlyExpenses: 700, salaryAccountId: "a1" };
  const cash: CashInput[] = [
    { id: "a1", name: "Cuenta nómina", balance: 2487, currency: "EUR", apr: 3, cashbackPercent: 0, updatedAt: daysAgo(40) },
    { id: "a2", name: "Cuenta de ahorro", balance: 2200, currency: "EUR", apr: 2, cashbackPercent: 0, updatedAt: daysAgo(3) },
    { id: "a3", name: "Cuenta común", balance: 176, currency: "EUR", apr: 0, cashbackPercent: 1, updatedAt: daysAgo(1) },
  ];
  const insurances: InsuranceInput[] = [
    { id: "s1", name: "Seguro de hogar", type: "HOME", provider: "Aseguradora de ejemplo", premium: 212, frequency: "ANNUAL", coverage: 90000, currency: "EUR", renewalDate: daysAgo(-120), startDate: null, accountId: "a1" },
    { id: "s2", name: "Seguro de salud", type: "HEALTH", provider: null, premium: 63, frequency: "MONTHLY", coverage: 0, currency: "EUR", renewalDate: null, startDate: null, accountId: "a1" },
  ];

  const refs = [
    { id: "r1", kind: "TASACION" as const, label: "Tasación hipotecaria", value: 131000, pricePerM2: null, date: daysAgo(220) },
    { id: "r2", kind: "NOTARIADO" as const, label: null, value: 155476, pricePerM2: 1654, date: daysAgo(12) },
    { id: "r3", kind: "ONLINE" as const, label: "Valorador online", value: 134000, pricePerM2: null, date: daysAgo(12) },
  ];
  const blend = blendValuation({
    refs: refs.map((r) => ({ kind: r.kind, label: r.label, value: r.value, date: r.date })),
    indexFor: () => ({ factor: 1.03, note: "MIVAU del municipio 1T→2T" }),
    mivau: { value: 200634, source: "MIVAU · municipio (>5 años) · 2T 2026" },
  });
  const properties: PropertyInput[] = [
    {
      id: "p1", name: "Vivienda habitual", currentValue: 131000, purchaseValue: 130000, purchaseDate: null,
      hasMortgage: true, mortgageBalance: 126000, mortgageTin: 3.41, mortgageMonths: 359,
      mortgageStartDate: daysAgo(35), mortgageAccountId: "a1",
      cadastralRef: null, address: null, province: "SALAMANCA", surfaceM2: 94, autoValuation: true,
      appraisedValue: Math.round(blend.value), appraisedAt: daysAgo(2),
      appraisalSource: blend.summary, appraisalDetail: blend.detail, references: refs,
    },
  ];

  const tx = (id: string, o: Partial<TransactionInput> & Pick<TransactionInput, "type" | "amount" | "category">): TransactionInput => ({
    kind: o.type === "INCOME" ? "Ingresos" : "Gastos variables", currency: "EUR", date: iso(monthStart), description: null, accountId: "a1", cashback: 0, createdAt: iso(monthStart), ...o, id,
  });
  const transactions: TransactionInput[] = [
    tx("t1", { type: "INCOME", amount: 1658, category: "Nómina", description: "Nómina del mes" }),
    tx("t2", { type: "EXPENSE", amount: 520, category: "Vivienda", description: "Pintura del salón", accountId: "a3", date: daysAgo(4) }),
    tx("t3", { type: "EXPENSE", amount: 76, category: "Suministros", accountId: "a3", date: daysAgo(3), cashback: 0.76 }),
    tx("t4", { type: "EXPENSE", amount: 45, category: "Alimentación", description: "Compra semanal", accountId: "a3", date: daysAgo(2) }),
    tx("t5", { type: "INCOME", amount: 109.7, category: "Venta EJ-ACCION", kind: "Venta", description: "Venta 4 part.", date: daysAgo(1) }),
  ];

  const summary = summarize({ profile, properties, holdings, cash, debts: [], insurances, transactions, fx });
  return {
    profile, properties, holdings, cash, debts: [], insurances,
    salaryAllocations: [{ id: "sa1", accountId: "a2", percent: 20 }],
    transactions, summary, stalePrices: ["EJ-METAL"], updatedAt: iso(now),
  };
}

/** Series precargadas para la gráfica (rendimiento diario e historial real). */
export function buildPreviewSeries(snapshot: PortfolioSnapshot) {
  const end = snapshot.summary.investments;
  const perf = Array.from({ length: 90 }, (_, i) => {
    const t = i / 89;
    const d = new Date(Date.now() - (89 - i) * 86_400_000);
    return { date: d.toISOString().slice(0, 10), value: Math.round(end * (0.86 + 0.14 * t + 0.02 * Math.sin(i / 5))) };
  });
  const snaps = Array.from({ length: 45 }, (_, i) => {
    const d = new Date(Date.now() - (44 - i) * 86_400_000);
    const k = 1 - (44 - i) * 0.0016;
    const s = snapshot.summary;
    return { day: d.toISOString().slice(0, 10), netWorth: Math.round(s.netWorth * k), investments: Math.round(s.investments * k), investmentCost: Math.round(s.investmentCost) };
  });
  return { perf, snaps };
}
