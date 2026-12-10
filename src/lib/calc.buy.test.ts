import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeBuy } from "./calc";

describe("computeBuy", () => {
  it("modo participaciones: suma unidades y pondera el precio medio por coste", () => {
    const r = computeBuy({ mode: "units", amount: 10, price: 12, quantity: 90, avgBuyPrice: 10 });
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.unitsIn, 10);
    assert.equal(r.cost, 120);
    assert.equal(r.quantity, 100);
    // (90*10 + 120) / 100 = 10,2
    assert.ok(Math.abs(r.avgBuyPrice - 10.2) < 1e-9);
  });

  it("modo €: unidades = importe / precio", () => {
    const r = computeBuy({ mode: "eur", amount: 300, price: 15, quantity: 100, avgBuyPrice: 10 });
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.unitsIn, 20);
    assert.equal(r.cost, 300);
    assert.equal(r.quantity, 120);
    // (100*10 + 300) / 120
    assert.ok(Math.abs(r.avgBuyPrice - 1300 / 120) < 1e-9);
  });

  it("posición sin participaciones manuales (solo DCA): el precio medio es el de compra", () => {
    const r = computeBuy({ mode: "units", amount: 5, price: 20, quantity: 0, avgBuyPrice: 0 });
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.quantity, 5);
    assert.equal(r.avgBuyPrice, 20);
  });

  it("rechaza cantidad o precio no positivos", () => {
    assert.equal(computeBuy({ mode: "units", amount: 0, price: 10, quantity: 1, avgBuyPrice: 1 }).ok, false);
    assert.equal(computeBuy({ mode: "eur", amount: 100, price: 0, quantity: 1, avgBuyPrice: 1 }).ok, false);
    assert.equal(computeBuy({ mode: "units", amount: -3, price: 10, quantity: 1, avgBuyPrice: 1 }).ok, false);
  });
});
