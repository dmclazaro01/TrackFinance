import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { accountTxDelta, type CashInput, type InsuranceInput, type TransactionInput } from "./calc";

const account = (over: Partial<CashInput> = {}): CashInput => ({
  id: "acc1",
  name: "Sabadell",
  balance: 257,
  currency: "EUR",
  apr: 0,
  cashbackPercent: 0,
  updatedAt: "2026-08-05T12:00:00.000Z",
  ...over,
});

const monthlyInsurance = (over: Partial<InsuranceInput> = {}): InsuranceInput => ({
  id: "ins1",
  name: "Seguro privado",
  type: "HEALTH",
  provider: null,
  premium: 63,
  frequency: "MONTHLY",
  coverage: 0,
  currency: "EUR",
  renewalDate: null,
  startDate: null,
  accountId: "acc1",
  ...over,
});

// Fecha fija: antes dependían del reloj del sistema y fallaban fuera de agosto.
const NOW = new Date("2026-08-20T12:00:00.000Z");

const tx = (over: Partial<TransactionInput> = {}): TransactionInput => ({
  id: "t1",
  type: "EXPENSE",
  kind: "Gastos variables",
  amount: 45,
  currency: "EUR",
  date: "2026-08-10T00:00:00.000Z",
  category: "Otros",
  description: null,
  accountId: "acc1",
  cashback: 0,
  ...over,
});

describe("accountTxDelta — recurrentes día 1", () => {
  it("no descuenta el recurrente del mes del ancla si el saldo se fijó después del día 1", () => {
    // Saldo real a día 5 ya refleja el seguro cobrado el día 1.
    const delta = accountTxDelta(
      account({ updatedAt: "2026-08-05T12:00:00.000Z" }),
      [],
      [monthlyInsurance()],
      [],
      [],
      NOW,
    );
    assert.equal(delta, 0);
  });

  it("tampoco descuenta el del mes del ancla si el saldo se fijó el día 1 (ya cobrado en el banco)", () => {
    const delta = accountTxDelta(
      account({ updatedAt: "2026-08-01T08:00:00.000Z" }),
      [],
      [monthlyInsurance()],
      [],
      [],
      NOW,
    );
    assert.equal(delta, 0);
  });

  it("descuenta recurrentes de meses posteriores al del ancla", () => {
    // Ancla en julio día 5 → julio no se cobra de nuevo; agosto (hoy) sí.
    const delta = accountTxDelta(
      account({ updatedAt: "2026-07-05T12:00:00.000Z" }),
      [],
      [monthlyInsurance()],
      [],
      [],
      NOW,
    );
    // julio (ancla mid-month) skip + agosto due = -63
    assert.equal(delta, -63);
  });

  it("sigue aplicando movimientos posteriores al ancla", () => {
    const txs: TransactionInput[] = [
      {
        id: "t1",
        type: "EXPENSE",
        kind: "Gastos variables",
        amount: 45,
        currency: "EUR",
        date: "2026-08-10T00:00:00.000Z",
        category: "Otros",
        description: "Vinilo",
        accountId: "acc1",
        cashback: 0,
      },
    ];
    const delta = accountTxDelta(
      account({ updatedAt: "2026-08-05T12:00:00.000Z" }),
      txs,
      [monthlyInsurance()],
      [],
      [],
      NOW,
    );
    assert.equal(delta, -45);
  });
});

describe("accountTxDelta — saldo fijado a mano", () => {
  // Saldo guardado el 1-oct a las 07:27 (hora local de los tests, ver dayStart).
  const setAt = new Date(2026, 9, 1, 7, 27).toISOString();
  const now = new Date(2026, 9, 1, 12, 0);
  const acc = account({ updatedAt: setAt });
  const sameDay = new Date(2026, 9, 1, 8, 0).toISOString();

  it("lo del mismo día ya registrado al fijar el saldo va incluido (no se suma)", () => {
    const nomina = tx({
      type: "INCOME",
      kind: "Ingresos",
      amount: 66.32,
      date: sameDay,
      createdAt: new Date(2026, 9, 1, 0, 0).toISOString(), // creada de madrugada
    });
    const gasto = tx({ amount: 76, date: sameDay, createdAt: new Date(2026, 9, 1, 7, 25).toISOString() });
    assert.equal(accountTxDelta(acc, [nomina, gasto], [], [], [], now), 0);
  });

  it("lo del mismo día registrado DESPUÉS de fijar el saldo sí cuenta", () => {
    const cafe = tx({ amount: 3, date: sameDay, createdAt: new Date(2026, 9, 1, 10, 0).toISOString() });
    assert.equal(accountTxDelta(acc, [cafe], [], [], [], now), -3);
  });

  it("lo fechado en días posteriores cuenta aunque se registrara antes", () => {
    const futuro = tx({
      amount: 20,
      date: new Date(2026, 9, 2, 9, 0).toISOString(),
      createdAt: new Date(2026, 8, 30, 9, 0).toISOString(),
    });
    assert.equal(accountTxDelta(acc, [futuro], [], [], [], now), -20);
  });

  it("lo de días anteriores nunca cuenta", () => {
    const viejo = tx({ amount: 50, date: new Date(2026, 8, 30, 9, 0).toISOString(), createdAt: now.toISOString() });
    assert.equal(accountTxDelta(acc, [viejo], [], [], [], now), 0);
  });
});
