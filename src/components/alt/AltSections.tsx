"use client";

import type { ReactNode } from "react";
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
import { Tag } from "./marks";
import { eur0, eur2 } from "./format";

type Props = { data: PortfolioSnapshot };

const dateShort = (iso: string) =>
  new Date(iso).toLocaleDateString("es-ES", { day: "2-digit", month: "short" });

function Empty({ children }: { children: string }) {
  return <div className="lm-empty">{children}</div>;
}

/** Cabecera de sección: título, una línea de contexto y las acciones. */
function SecHead({ id, title, note, actions }: { id: string; title: string; note?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="lm-sec-h">
      <div>
        <h2 id={id}>{title}</h2>
        {note && <p>{note}</p>}
      </div>
      {actions && <div className="lm-acts">{actions}</div>}
    </div>
  );
}

// ── Inmuebles ─────────────────────────────────────────────────────────────
export function PropertiesSection({ data }: Props) {
  const { properties, cash } = data;
  const base = data.summary.base;
  const c = (v: number) => eur0(v, base);
  return (
    <section id="inmuebles" aria-labelledby="h-inmuebles" className="lm-sec">
      <div className="lm-wrap">
        <SecHead
          id="h-inmuebles"
          title="Inmuebles"
          note="Valor de cada inmueble, su hipoteca y el capital que ya es tuyo."
          actions={<AddPropertyButton accounts={cash} />}
        />
        {properties.length === 0 ? (
          <Empty>Añade tus inmuebles y sus hipotecas para ver su efecto en el patrimonio.</Empty>
        ) : (
          <div className={`lm-props${properties.length > 1 ? " two" : ""}`}>
            {properties.map((p) => {
              const value = propertyValue(p);
              const mort = mortgageStatus(p);
              const equity = value - mort.balance;
              const appraised = p.autoValuation && p.appraisedValue != null;
              return (
                <article key={p.id} className="lm-prop">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3>{p.name}</h3>
                      <p className="lm-note">
                        {appraised
                          ? `Tasación estimada${p.surfaceM2 ? ` · ${p.surfaceM2} m²` : ""}${
                              p.appraisedAt ? ` · ${new Date(p.appraisedAt).toLocaleDateString("es-ES")}` : ""
                            }`
                          : "Valor introducido por ti"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 flex-none">
                      <EditPropertyButton property={p} accounts={cash} />
                      <DeleteButton id={p.id} kind="property" name={p.name} />
                    </div>
                  </div>
                  <div className="lm-prop-val">
                    {c(value)}
                    <Tag
                      kind={appraised ? "estimated" : "verified"}
                      why={appraised ? "tasación calculada a partir del Catastro y las referencias" : "valor fijado por ti"}
                    />
                  </div>
                  {appraised && (
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 lm-small">
                      <form action={refreshPropertyValuation} className="inline">
                        <input type="hidden" name="id" value={p.id} />
                        <button type="submit" className="lm-link lm-muted inline-flex items-center gap-1.5" title="Volver a calcular la tasación">
                          <RefreshIcon size={14} /> Actualizar tasación
                        </button>
                      </form>
                      <PropertyReferencesButton property={p} base={base} />
                    </div>
                  )}
                  {appraised && <AppraisalBreakdown source={p.appraisalSource} detail={p.appraisalDetail} base={base} />}
                  <div className="mt-6">
                    {p.purchaseValue > 0 && (
                      <div className="lm-kv">
                        <span>
                          {p.purchaseDate
                            ? `Comprada · ${new Date(p.purchaseDate).toLocaleDateString("es-ES")}`
                            : "Valor de compra"}
                        </span>
                        <span className="lm-num">{c(p.purchaseValue)}</span>
                      </div>
                    )}
                    {p.hasMortgage ? (
                      <>
                        <div className="lm-kv">
                          <span>Hipoteca pendiente</span>
                          <span className="lm-num">
                            {c(mort.balance)}
                            <Tag kind="estimated" why="capital pendiente calculado con el cuadro de amortización" />
                          </span>
                        </div>
                        <div className="lm-kv"><span>TIN</span><span className="lm-num">{p.mortgageTin} %</span></div>
                        <div className="lm-kv"><span>Cuota mensual</span><span className="lm-num">{eur2(mort.payment, base)}</span></div>
                        <div className="lm-kv strong"><span>Capital tuyo (equity)</span><span className="lm-num">{c(equity)}</span></div>
                      </>
                    ) : (
                      <div className="lm-kv strong"><span>Sin hipoteca · capital tuyo</span><span className="lm-num">{c(equity)}</span></div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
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
    <section id="cuentas" aria-labelledby="h-cuentas" className="lm-sec lm-alt">
      <div className="lm-wrap">
        <SecHead id="h-cuentas" title="Cuentas" note="Efectivo disponible y deudas pendientes." />
        <div className="lm-two">
          <div>
            <div className="lm-sub-h">
              <h3>Efectivo</h3>
              <div className="lm-acts">
                <a href="/dashboard/bancos" className="btn btn-ghost" title="Sincronizar saldos y movimientos con tus bancos (solo lectura)">
                  Conectar bancos
                </a>
                <AddCashButton />
              </div>
            </div>
            {cash.length === 0 ? (
              <Empty>Sin cuentas registradas.</Empty>
            ) : (
              <div style={{ borderTop: "1px solid var(--border)" }}>
                {cash.map((a) => {
                  const eff = cashEffective(a, accountTxDelta(a, transactions, insurances, properties, debts));
                  const flow = accountFlow(a.id);
                  const projected = Math.abs(eff.effectiveBalance - a.balance) > 0.005;
                  return (
                    <div key={a.id} className="lm-item">
                      <div className="c-name">
                        <b>{a.name}</b>
                        <div className="lm-note">
                          {a.currency}
                          {a.apr > 0 && ` · ${a.apr} % TAE · +${eur2(eff.monthlyGeneration, a.currency)}/mes`}
                          {projected && ` · proyectado desde ${eur0(a.balance, a.currency)}`}
                        </div>
                        {flow.hasLinks && (
                          <div className="lm-note">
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
                          {eur0(eff.effectiveBalance, a.currency)}
                          <Tag kind={projected ? "estimated" : "verified"} why="saldo proyectado desde el último que fijaste" />
                        </strong>
                        <EditCashButton cash={a} effectiveBalance={eff.effectiveBalance} />
                        <DeleteButton id={a.id} kind="cash" name={a.name} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <div className="lm-sub-h">
              <h3>Deudas y préstamos</h3>
              <AddDebtButton accounts={cash} />
            </div>
            {debts.length === 0 ? (
              <Empty>Sin deudas registradas.</Empty>
            ) : (
              <div style={{ borderTop: "1px solid var(--border)" }}>
                {debts.map((d) => {
                  const ds = debtStatus(d);
                  return (
                    <div key={d.id} className="lm-item">
                      <div className="c-name">
                        <b>{d.name}</b>
                        <div className="lm-note">{d.tin} % · cuota {eur2(ds.payment, base)}/mes</div>
                      </div>
                      <div className="c-right">
                        <strong className="text-negative">
                          {c(ds.balance)}
                          <Tag kind="estimated" why="capital pendiente calculado con el cuadro de amortización" />
                        </strong>
                        <EditDebtButton debt={d} accounts={cash} />
                        <DeleteButton id={d.id} kind="debt" name={d.name} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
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
    <section id="movimientos" aria-labelledby="h-movimientos" className="lm-sec">
      <div className="lm-wrap">
        <SecHead
          id="h-movimientos"
          title="Movimientos"
          note="Ingresos y gastos registrados este mes."
          actions={
            <>
              <a href="/dashboard/movimientos" className="btn btn-ghost">
                Ver histórico mensual <ChevronRightIcon />
              </a>
              <AddTransactionButton accounts={cash} />
            </>
          }
        />

        <dl className="lm-strip s5">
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
          <div>
            {/* Tabla real; los roles ARIA explícitos mantienen la semántica aunque el CSS cambie el display. */}
            <table className="lm-list" role="table" aria-label="Movimientos">
              <thead role="rowgroup">
                <tr className="lm-head lm-tx" role="row">
                  <th scope="col" role="columnheader" className="lm-th-plain">Fecha</th>
                  <th scope="col" role="columnheader" className="lm-th-plain">Concepto</th>
                  <th scope="col" role="columnheader" className="lm-th-plain">Cuenta</th>
                  <th scope="col" role="columnheader" className="lm-th-plain" style={{ textAlign: "right" }}>Importe</th>
                  <th scope="col" role="columnheader" className="lm-th-plain" style={{ textAlign: "right" }}>Cashback</th>
                  <th scope="col" role="columnheader" className="lm-th-plain">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup">
              {transactions.map((t) => {
                const income = t.type === "INCOME";
                return (
                  <tr key={t.id} role="row" className="lm-row lm-tx">
                    <td role="cell" className="c-date lm-muted lm-small">{dateShort(t.date)}</td>
                    <td role="cell" className="c-name">
                      <b>{t.category ?? (income ? "Ingreso" : "Gasto")}</b>
                      {t.description && <span className="lm-muted"> · {t.description}</span>}
                    </td>
                    <td role="cell" className="c-meta lm-note">
                      <span className="lm-only-narrow">{dateShort(t.date)} · </span>
                      {accountName(t.accountId)}
                    </td>
                    <td role="cell" className={`c-amount c-num ${income ? "text-positive" : "text-negative"}`}>
                      <span className="sr-only">{income ? "Ingreso: " : "Gasto: "}</span>
                      {income ? "+" : "−"}{eur2(t.amount, t.currency)}
                    </td>
                    <td role="cell" className="c-cb c-num text-positive">{t.cashback > 0 ? `+${eur2(t.cashback, t.currency)}` : ""}</td>
                    <td role="cell" className="c-act">
                      <EditTransactionButton transaction={t} accounts={cash} />
                      <DeleteButton id={t.id} kind="transaction" name={`movimiento: ${t.description || t.category || "sin concepto"}`} />
                    </td>
                  </tr>
                );
              })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

// ── Seguros ───────────────────────────────────────────────────────────────
export function InsuranceSection({ data }: Props) {
  const { insurances, cash, summary } = data;
  const c = (v: number) => eur2(v, summary.base);
  return (
    <section id="seguros" aria-labelledby="h-seguros" className="lm-sec lm-alt">
      <div className="lm-wrap">
        <SecHead
          id="h-seguros"
          title="Seguros"
          note={`Hogar, vida, salud, coche. La prima se suma a tu gasto mensual (${c(summary.insuranceMonthly)}/mes).`}
          actions={<AddInsuranceButton accounts={cash} />}
        />
        {insurances.length === 0 ? (
          <Empty>Sin seguros registrados.</Empty>
        ) : (
          <div style={{ borderTop: "1px solid var(--border)" }}>
            {insurances.map((i) => (
              <div key={i.id} className="lm-item">
                <div className="c-name">
                  <b>{i.name}</b>
                  <div className="lm-note">
                    {INSURANCE_LABEL[i.type] ?? i.type}
                    {i.provider ? ` · ${i.provider}` : ""}
                    {i.coverage > 0 ? ` · capital asegurado ${eur0(i.coverage, i.currency)}` : ""}
                    {i.renewalDate ? ` · renueva el ${new Date(i.renewalDate).toLocaleDateString("es-ES")}` : ""}
                  </div>
                </div>
                <div className="c-right">
                  <strong>
                    {eur2(i.premium, i.currency)}
                    <span className="lm-muted">&nbsp;/ {FREQ_LABEL[i.frequency] ?? i.frequency}</span>
                  </strong>
                  <EditInsuranceButton insurance={i} accounts={cash} />
                  <DeleteButton id={i.id} kind="insurance" name={i.name} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

// ── Nómina y flujo mensual ────────────────────────────────────────────────
export function ProfileSection({ data }: Props) {
  const { profile, summary, cash, salaryAllocations } = data;
  const c = (v: number) => eur0(v, summary.base);
  return (
    <section id="perfil" aria-labelledby="h-perfil" className="lm-sec">
      <div className="lm-wrap">
        <SecHead
          id="h-perfil"
          title="Nómina y flujo mensual"
          note="Tu nómina y cómo se reparte entre cuentas."
          actions={<EditProfileButton profile={profile} accounts={cash} allocations={salaryAllocations} />}
        />
        <dl className="lm-strip s4" style={{ marginBottom: 0 }}>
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
      </div>
    </section>
  );
}
