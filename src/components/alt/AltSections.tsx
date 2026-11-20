"use client";

import type { PortfolioSnapshot } from "@/lib/portfolio";
import {
  accountTxDelta,
  cashEffective,
  debtStatus,
  monthlyFromFrequency,
  mortgageStatus,
  propertyValue,
} from "@/lib/calc";
import { refreshPropertyValuation } from "@/app/actions";
import { ChevronRightIcon, RefreshIcon } from "@/components/icons";
import { INSURANCE_LABEL, FREQ_LABEL } from "@/components/dashboard/labels";
import { DeleteButton } from "@/components/dashboard/widgets";
import { AppraisalBreakdown } from "@/components/dashboard/AppraisalBreakdown";
import {
  AddCashButton,
  EditCashButton,
  AddDebtButton,
  EditDebtButton,
  AddInsuranceButton,
  EditInsuranceButton,
  AddPropertyButton,
  EditPropertyButton,
  AddTransactionButton,
  EditTransactionButton,
  EditProfileButton,
  PropertyReferencesButton,
} from "@/components/Manage";
import { ThreadMark } from "./marks";
import { eur0, eur2 } from "./format";

type Props = { data: PortfolioSnapshot };

const dateShort = (iso: string) =>
  new Date(iso).toLocaleDateString("es-ES", { day: "2-digit", month: "short" });

function Empty({ children }: { children: string }) {
  return <div className="alt-empty">{children}</div>;
}

// ── Inmuebles ─────────────────────────────────────────────────────────────
export function PropertiesSection({ data }: Props) {
  const { properties, cash } = data;
  const base = data.summary.base;
  const c = (v: number) => eur0(v, base);
  return (
    <section id="inmuebles" aria-labelledby="h-inmuebles" style={{ "--cat": "var(--viv)" } as React.CSSProperties}>
      <div className="alt-sec-h">
        <div>
          <h2 id="h-inmuebles">Inmuebles</h2>
          <p>Valor de cada inmueble, su hipoteca y el capital que ya es tuyo.</p>
        </div>
        <AddPropertyButton accounts={cash} />
      </div>
      {properties.length === 0 ? (
        <Empty>Añade tus inmuebles y sus hipotecas para ver su efecto en el patrimonio.</Empty>
      ) : (
        <div className={`alt-props${properties.length > 1 ? " two" : ""}`}>
          {properties.map((p) => {
            const value = propertyValue(p);
            const mort = mortgageStatus(p);
            const equity = value - mort.balance;
            const appraised = p.autoValuation && p.appraisedValue != null;
            return (
              <article key={p.id} className="alt-panel">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold">{p.name}</h3>
                    <p className="alt-note">
                      {appraised
                        ? `Tasación estimada${p.surfaceM2 ? ` · ${p.surfaceM2} m²` : ""}${
                            p.appraisedAt ? ` · ${new Date(p.appraisedAt).toLocaleDateString("es-ES")}` : ""
                          }`
                        : "Valor introducido por ti"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 flex-none">
                    <EditPropertyButton property={p} accounts={cash} />
                    <DeleteButton id={p.id} kind="property" />
                  </div>
                </div>
                <div className="mt-3 flex items-center text-3xl font-bold tracking-tight">
                  <ThreadMark
                    kind={appraised ? "estimated" : "verified"}
                    why={appraised ? "tasación calculada a partir del Catastro y las referencias" : "valor fijado por ti"}
                  />
                  {c(value)}
                </div>
                {appraised && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <form action={refreshPropertyValuation} className="inline">
                      <input type="hidden" name="id" value={p.id} />
                      <button type="submit" className="alt-muted hover:text-[var(--foreground)] inline-flex items-center gap-1.5" title="Volver a calcular la tasación">
                        <RefreshIcon size={14} /> Actualizar tasación
                      </button>
                    </form>
                    <PropertyReferencesButton property={p} base={base} />
                  </div>
                )}
                {appraised && <AppraisalBreakdown source={p.appraisalSource} detail={p.appraisalDetail} base={base} />}
                <div className="mt-4">
                  {p.purchaseValue > 0 && (
                    <div className="alt-kv">
                      <span>
                        {p.purchaseDate
                          ? `Comprada · ${new Date(p.purchaseDate).toLocaleDateString("es-ES")}`
                          : "Valor de compra"}
                      </span>
                      <span>{c(p.purchaseValue)}</span>
                    </div>
                  )}
                  {p.hasMortgage ? (
                    <>
                      <div className="alt-kv"><span>Hipoteca pendiente</span><span className="inline-flex items-center"><ThreadMark kind="estimated" why="capital pendiente calculado con el cuadro de amortización" />{c(mort.balance)}</span></div>
                      <div className="alt-kv"><span>TIN</span><span>{p.mortgageTin} %</span></div>
                      <div className="alt-kv"><span>Cuota mensual</span><span>{eur2(mort.payment, base)}</span></div>
                      <div className="alt-kv strong"><span>Capital tuyo (equity)</span><span>{c(equity)}</span></div>
                    </>
                  ) : (
                    <div className="alt-kv strong"><span>Sin hipoteca · capital tuyo</span><span>{c(equity)}</span></div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ── Efectivo y deudas ─────────────────────────────────────────────────────
export function CashDebtSection({ data }: Props) {
  const { cash, debts, transactions, insurances, properties, profile, salaryAllocations } = data;
  const base = data.summary.base;
  const c = (v: number) => eur0(v, base);

  const allocByAccount = salaryAllocations.reduce<Record<string, number>>((m, a) => {
    m[a.accountId] = (m[a.accountId] ?? 0) + a.percent;
    return m;
  }, {});
  const restPct = Math.max(0, 100 - salaryAllocations.reduce((s, a) => s + a.percent, 0));
  const accountFlow = (id: string) => {
    const pct = (allocByAccount[id] ?? 0) + (profile.salaryAccountId === id ? restPct : 0);
    const salaryIn = (profile.netMonthly * pct) / 100;
    const out =
      insurances.filter((i) => i.accountId === id).reduce((s, i) => s + monthlyFromFrequency(i.premium, i.frequency), 0) +
      debts.filter((d) => d.accountId === id).reduce((s, d) => s + debtStatus(d).payment, 0) +
      properties.filter((p) => p.hasMortgage && p.mortgageAccountId === id).reduce((s, p) => s + mortgageStatus(p).payment, 0);
    return { salaryIn, out, net: salaryIn - out, hasLinks: salaryIn > 0 || out > 0 };
  };

  return (
    <section id="cuentas" aria-labelledby="h-cuentas" className="alt-two">
      <div className="alt-flat" style={{ "--cat": "var(--efe)" } as React.CSSProperties}>
        <div className="alt-sec-h">
          <h2 id="h-cuentas">Efectivo y cuentas</h2>
          <AddCashButton />
        </div>
        {cash.length === 0 ? (
          <Empty>Sin cuentas registradas.</Empty>
        ) : (
          <div>
            {cash.map((a) => {
              const eff = cashEffective(a, accountTxDelta(a, transactions, insurances, properties, debts));
              const flow = accountFlow(a.id);
              const projected = Math.abs(eff.effectiveBalance - a.balance) > 0.005;
              return (
                <div key={a.id} className="alt-item">
                  <div className="c-name">
                    <b>{a.name}</b>
                    <div className="alt-note">
                      {a.currency}
                      {a.apr > 0 && ` · ${a.apr} % TAE · +${eur2(eff.monthlyGeneration, a.currency)}/mes`}
                      {projected && ` · proyectado desde ${eur0(a.balance, a.currency)}`}
                    </div>
                    {flow.hasLinks && (
                      <div className="alt-note">
                        <span className={flow.net >= 0 ? "text-positive" : "text-negative"}>
                          Flujo asociado {flow.net >= 0 ? "+" : ""}{c(flow.net)}/mes
                        </span>
                        {flow.salaryIn > 0 && ` · nómina +${c(flow.salaryIn)}`}
                        {flow.out > 0 && ` · pagos −${c(flow.out)}`}
                      </div>
                    )}
                  </div>
                  <div className="c-right">
                    <strong>
                      <ThreadMark kind={projected ? "estimated" : "verified"} why={projected ? "saldo proyectado desde el último que fijaste" : "saldo fijado por ti"} />
                      {eur0(eff.effectiveBalance, a.currency)}
                    </strong>
                    <EditCashButton cash={a} effectiveBalance={eff.effectiveBalance} />
                    <DeleteButton id={a.id} kind="cash" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="alt-flat" style={{ "--cat": "var(--pas)" } as React.CSSProperties}>
        <div className="alt-sec-h">
          <h2>Deudas y préstamos</h2>
          <AddDebtButton accounts={cash} />
        </div>
        {debts.length === 0 ? (
          <Empty>Sin deudas registradas.</Empty>
        ) : (
          <div>
            {debts.map((d) => {
              const ds = debtStatus(d);
              return (
                <div key={d.id} className="alt-item">
                  <div className="c-name">
                    <b>{d.name}</b>
                    <div className="alt-note">{d.tin} % · cuota {eur2(ds.payment, base)}/mes</div>
                  </div>
                  <div className="c-right">
                    <strong className="text-negative">
                      <ThreadMark kind="estimated" why="capital pendiente calculado con el cuadro de amortización" />
                      {c(ds.balance)}
                    </strong>
                    <EditDebtButton debt={d} accounts={cash} />
                    <DeleteButton id={d.id} kind="debt" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

// ── Movimientos del mes ───────────────────────────────────────────────────
export function MovementsSection({ data }: Props) {
  const { summary, transactions, cash } = data;
  const base = summary.base;
  const c = (v: number) => eur0(v, base);
  const accountName = (id: string | null) => (id ? (cash.find((a) => a.id === id)?.name ?? "—") : "—");
  const m = summary.txMonth;
  return (
    <section id="movimientos" aria-labelledby="h-movimientos">
      <div className="alt-sec-h">
        <div>
          <h2 id="h-movimientos">Movimientos</h2>
          <p>Ingresos y gastos registrados este mes.</p>
        </div>
        <div className="alt-acts">
          <a href="/dashboard/movimientos" className="btn btn-ghost text-sm">
            Histórico mensual <ChevronRightIcon />
          </a>
          <AddTransactionButton accounts={cash} />
        </div>
      </div>

      <dl className="alt-strip s5" style={{ marginBottom: 24 }}>
        <div><dt>Ingresos</dt><dd className="text-positive">{c(m.income)}</dd></div>
        <div><dt>Gastos</dt><dd className="text-negative">{c(m.expenses)}</dd></div>
        <div>
          <dt>Inversiones</dt>
          <dd>{c(m.investments)}{m.dca > 0 && <small>incluye {c(m.dca)} de DCA</small>}</dd>
        </div>
        <div><dt>Cashback</dt><dd className={m.cashback > 0 ? "text-positive" : ""}>{eur2(m.cashback, base)}</dd></div>
        <div><dt>Neto del mes</dt><dd className={m.net >= 0 ? "text-positive" : "text-negative"}>{c(m.net)}</dd></div>
      </dl>

      {transactions.length === 0 ? (
        <Empty>Sin movimientos. Añade tus ingresos y gastos; el cashback se calcula solo si la cuenta lo tiene.</Empty>
      ) : (
        <div className="alt-flat">
          <div className="alt-hrow alt-tx alt-tx-h" aria-hidden="true">
            <span>Fecha</span><span>Concepto</span><span>Cuenta</span><span className="c-num" style={{ textAlign: "right" }}>Importe</span><span style={{ textAlign: "right" }}>Cashback</span><span />
          </div>
          <ul className="alt-list">
            {transactions.map((t) => {
              const income = t.type === "INCOME";
              return (
                <li key={t.id} className="alt-row alt-tx">
                  <span className="c-date alt-muted">{dateShort(t.date)}</span>
                  <div className="c-name">
                    <b>{t.category ?? (income ? "Ingreso" : "Gasto")}</b>
                    {t.description && <span className="alt-muted"> · {t.description}</span>}
                  </div>
                  <span className="c-meta alt-note">
                    <span className="alt-only-narrow">{dateShort(t.date)} · </span>
                    {accountName(t.accountId)}
                  </span>
                  <span className={`c-amount c-num ${income ? "text-positive" : "text-negative"}`}>
                    {income ? "+" : "−"}{eur2(t.amount, t.currency)}
                  </span>
                  <span className="c-cb c-num text-positive">{t.cashback > 0 ? `+${eur2(t.cashback, t.currency)}` : ""}</span>
                  <span className="c-act">
                    <EditTransactionButton transaction={t} accounts={cash} />
                    <DeleteButton id={t.id} kind="transaction" />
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

// ── Seguros ───────────────────────────────────────────────────────────────
export function InsuranceSection({ data }: Props) {
  const { insurances, cash, summary } = data;
  const c = (v: number) => eur2(v, summary.base);
  return (
    <section id="seguros" aria-labelledby="h-seguros" style={{ "--cat": "var(--pas)" } as React.CSSProperties}>
      <div className="alt-sec-h">
        <div>
          <h2 id="h-seguros">Seguros</h2>
          <p>Hogar, vida, salud, coche… La prima se suma a tu gasto mensual ({c(summary.insuranceMonthly)}/mes).</p>
        </div>
        <AddInsuranceButton accounts={cash} />
      </div>
      {insurances.length === 0 ? (
        <Empty>Sin seguros registrados.</Empty>
      ) : (
        <div className="alt-flat">
          {insurances.map((i) => (
            <div key={i.id} className="alt-item">
              <div className="c-name">
                <b>{i.name}</b>
                <div className="alt-note">
                  {INSURANCE_LABEL[i.type] ?? i.type}
                  {i.provider ? ` · ${i.provider}` : ""}
                  {i.coverage > 0 ? ` · capital asegurado ${eur0(i.coverage, i.currency)}` : ""}
                  {i.renewalDate ? ` · renueva el ${new Date(i.renewalDate).toLocaleDateString("es-ES")}` : ""}
                </div>
              </div>
              <div className="c-right">
                <strong>
                  {eur2(i.premium, i.currency)}
                  <span className="alt-muted font-normal">&nbsp;/ {FREQ_LABEL[i.frequency] ?? i.frequency}</span>
                </strong>
                <EditInsuranceButton insurance={i} accounts={cash} />
                <DeleteButton id={i.id} kind="insurance" />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ── Perfil y nómina ───────────────────────────────────────────────────────
export function ProfileSection({ data }: Props) {
  const { profile, summary, cash, salaryAllocations } = data;
  const c = (v: number) => eur0(v, summary.base);
  return (
    <section id="perfil" aria-labelledby="h-perfil">
      <div className="alt-sec-h">
        <div>
          <h2 id="h-perfil">Ingresos y flujo mensual</h2>
          <p>Tu nómina y cómo se reparte entre cuentas.</p>
        </div>
        <EditProfileButton profile={profile} accounts={cash} allocations={salaryAllocations} />
      </div>
      <dl className="alt-strip s4">
        <div><dt>Salario bruto anual</dt><dd>{c(profile.grossSalary)}</dd></div>
        <div>
          <dt>Ingreso neto mensual</dt>
          <dd>
            {c(summary.monthlyIncome)}
            {summary.cashInterestMonthly > 0 && <small>+ {c(summary.cashInterestMonthly)}/mes de remuneración de cuentas, ya en el saldo</small>}
          </dd>
        </div>
        <div><dt>Gastos y cuotas al mes</dt><dd>{c(summary.monthlyOutflow)}</dd></div>
        <div><dt>Ahorro mensual</dt><dd className={summary.monthlyNet >= 0 ? "text-positive" : "text-negative"}>{c(summary.monthlyNet)}</dd></div>
      </dl>
    </section>
  );
}
