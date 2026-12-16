import test from "node:test";
import assert from "node:assert/strict";
import { mapBankTransaction, pickBalance, type RawBankTx } from "./bankMap";

const base: RawBankTx = {
  entry_reference: "R1",
  transaction_amount: { amount: "12.50", currency: "EUR" },
  credit_debit_indicator: "DBIT",
  status: "BOOK",
  booking_date: "2026-11-03",
  creditor: { name: "Mercadona" },
  remittance_information: ["Compra tarjeta"],
};

test("un cargo contabilizado es un gasto con importe positivo", () => {
  const m = mapBankTransaction(base, "ES00IBAN");
  assert.ok(m);
  assert.equal(m.type, "EXPENSE");
  assert.equal(m.amount, 12.5);
  assert.equal(m.externalId, "eb:ES00IBAN:R1");
  assert.equal(m.description, "Mercadona — Compra tarjeta");
  assert.equal(m.date.toISOString().slice(0, 10), "2026-11-03");
});

test("un abono es un ingreso y usa al ordenante como contraparte", () => {
  const m = mapBankTransaction(
    { ...base, credit_debit_indicator: "CRDT", creditor: null, debtor: { name: "Empresa SA" }, remittance_information: [] },
    "K",
  );
  assert.equal(m?.type, "INCOME");
  assert.equal(m?.description, "Empresa SA");
});

test("ignora pendientes, importes nulos y fechas inválidas", () => {
  assert.equal(mapBankTransaction({ ...base, status: "PDNG" }, "K"), null);
  assert.equal(mapBankTransaction({ ...base, transaction_amount: { amount: "0", currency: "EUR" } }, "K"), null);
  assert.equal(mapBankTransaction({ ...base, booking_date: null }, "K"), null);
});

test("sin referencia, el id es estable y distingue importes", () => {
  const a = { ...base, entry_reference: null };
  const x = mapBankTransaction(a, "K");
  const y = mapBankTransaction(a, "K");
  const z = mapBankTransaction({ ...a, transaction_amount: { amount: "13.00", currency: "EUR" } }, "K");
  assert.equal(x?.externalId, y?.externalId);
  assert.notEqual(x?.externalId, z?.externalId);
});

test("pickBalance prefiere el saldo contabilizado y respeta la moneda", () => {
  const b = [
    { balance_type: "ITAV", balance_amount: { amount: "900.00", currency: "EUR" } },
    { balance_type: "CLBD", balance_amount: { amount: "1000.50", currency: "EUR" } },
    { balance_type: "CLBD", balance_amount: { amount: "5", currency: "USD" } },
  ];
  assert.equal(pickBalance(b, "EUR"), 1000.5);
  assert.equal(pickBalance(b, "GBP"), null);
});

test("pickBalance aplica el signo cuando el banco lo marca aparte", () => {
  assert.equal(
    pickBalance([{ balance_type: "ITBD", balance_amount: { amount: "120.00", currency: "EUR" }, credit_debit_indicator: "DBIT" }], "EUR"),
    -120,
  );
});

import { ignoreReason, keywordsFrom, mentionsOwner, type MappedTx } from "./bankMap";

const mk = (over: Partial<MappedTx>): MappedTx => ({
  externalId: "x",
  type: "INCOME",
  kind: "Ingresos",
  amount: 100,
  currency: "EUR",
  date: new Date("2026-11-30T12:00:00Z"),
  description: null,
  ...over,
});
const ctx = { ownName: "Daniel Lázaro", netMonthly: 1658, isSalaryAccount: false };

test("mentionsOwner tolera tildes, mayúsculas y caracteres perdidos", () => {
  assert.equal(mentionsOwner("TRANSFERENCIA A FAVOR DE Daniel Lázaro Rubio", "Daniel Lázaro"), true);
  assert.equal(mentionsOwner("TRANSFERENCIA DE DANIEL LAZARO RUBIO, .", "Daniel Lázaro"), true);
  assert.equal(mentionsOwner("TRANSFERENCIA INMEDIATA DE Daniel L zaro Rubio,", "Daniel Lázaro"), true);
  assert.equal(mentionsOwner("RECIBO ENI PLENITUDE", "Daniel Lázaro"), false);
  assert.equal(mentionsOwner("Daniel Pérez", "Daniel Lázaro"), false);
  assert.equal(mentionsOwner("Daniel Lázaro", "Daniel"), false); // un solo nombre: no basta
});

test("los traspasos propios se ignoran en cualquier fecha del mes", () => {
  assert.equal(ignoreReason(mk({ description: "TRANSFERENCIA DE DANIEL LAZARO RUBIO" }), ctx), "traspaso");
  assert.equal(ignoreReason(mk({ type: "EXPENSE", date: new Date("2026-12-02T12:00:00Z"), description: "A FAVOR DE Daniel Lázaro" }), ctx), "traspaso");
  assert.equal(ignoreReason(mk({ date: new Date("2026-11-14T12:00:00Z"), description: "DE Daniel Lázaro" }), ctx), "traspaso");
  assert.equal(
    ignoreReason(mk({ type: "EXPENSE", amount: 1200, date: new Date("2026-12-09T12:00:00Z"), description: "DANIEL LAZARO RUBIO — TRANSFERENCIA A DANIEL LAZARO RUBIO" }), ctx),
    "traspaso",
  );
  // Un Bizum de otra persona a mitad de mes sigue importándose.
  assert.equal(ignoreReason(mk({ date: new Date("2026-12-14T12:00:00Z"), description: "BIZUM DE Sergio Trigo Calleja" }), ctx), null);
});

test("la nómina se ignora por texto, o por importe solo en la cuenta de la nómina", () => {
  assert.equal(ignoreReason(mk({ description: "NOMINA EMPRESA SA" }), ctx), "nomina");
  assert.equal(ignoreReason(mk({ amount: 1600 }), { ...ctx, isSalaryAccount: true }), "nomina");
  assert.equal(ignoreReason(mk({ amount: 1600 }), ctx), null);
  assert.equal(ignoreReason(mk({ amount: 400 }), { ...ctx, isSalaryAccount: true }), null);
});

test("un recibo de final de mes no se ignora", () => {
  assert.equal(ignoreReason(mk({ type: "EXPENSE", amount: 61.7, description: "RECIBO DKV SEGUROS" }), ctx), null);
});

test("keywordsFrom usa proveedor y nombre, sin palabras genéricas", () => {
  assert.deepEqual(keywordsFrom("Seguro privado", "DKV").sort(), ["dkv", "privado"]);
  assert.deepEqual(keywordsFrom("Comunidad", null), ["comunidad"]);
  assert.deepEqual(keywordsFrom("Seguro hogar"), ["hogar"]);
});

test("los gastos fijos conocidos no se importan, en cualquier fecha", () => {
  const f = { ...ctx, fixedKeywords: keywordsFrom("Seguro privado", "DKV").concat(keywordsFrom("Comunidad")), hasLoan: true };
  const exp = (description: string, date = "2026-11-17T12:00:00Z") => mk({ type: "EXPENSE", amount: 61.7, date: new Date(date), description });
  assert.equal(ignoreReason(exp("RECIBO DKV SEGUROS Y REASEGUROS, S.A."), f), "fijo");
  assert.equal(ignoreReason(exp("COMUNIDAD 2A"), f), "fijo");
  assert.equal(ignoreReason(exp("CUOTA PRESTAMO 0049 1234"), f), "fijo");
  assert.equal(ignoreReason(exp("RECIBO ENI PLENITUDE IBERIA"), f), null);
  assert.equal(ignoreReason(exp("CUOTA PRESTAMO 0049 1234"), { ...f, hasLoan: false }), null);
  // un ingreso nunca se descarta por parecerse a un gasto fijo
  assert.equal(ignoreReason(mk({ type: "INCOME", description: "ABONO DKV" }), f), null);
});
