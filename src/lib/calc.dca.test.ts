import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  dcaContributionDates,
  dcaNextDate,
  toDcaPauses,
  activeDcaPause,
  type DcaPause,
} from "./calc";

const L = (y: number, m: number, d: number, h = 0) => new Date(y, m - 1, d, h).toISOString();
const months = (ds: Date[]) => ds.map((d) => `${d.getFullYear()}-${d.getMonth() + 1}`);

describe("DCA — pausas", () => {
  const start = L(2026, 8, 1); // plan de día 1
  const now = new Date(2026, 10, 15); // 15-nov-2026

  it("sin pausas: una aportación por mes (ago–nov)", () => {
    assert.deepEqual(months(dcaContributionDates(start, now)), ["2026-8", "2026-9", "2026-10", "2026-11"]);
  });

  it("una pausa cerrada omite sólo los meses que cubre", () => {
    const pauses: DcaPause[] = [{ from: L(2026, 10, 1), to: L(2026, 10, 20) }];
    assert.deepEqual(months(dcaContributionDates(start, now, pauses)), ["2026-8", "2026-9", "2026-11"]);
  });

  it("una pausa abierta corta desde su inicio y no hay próxima fecha", () => {
    const pauses: DcaPause[] = [{ from: L(2026, 10, 1), to: null }];
    assert.deepEqual(months(dcaContributionDates(start, now, pauses)), ["2026-8", "2026-9"]);
    assert.equal(dcaNextDate(start, now, pauses), null);
  });

  it("pausar «desde el mes que viene» mantiene la aportación del mes en curso", () => {
    const oct15 = new Date(2026, 9, 15);
    const pauses: DcaPause[] = [{ from: L(2026, 11, 1), to: null }];
    assert.deepEqual(months(dcaContributionDates(start, oct15, pauses)), ["2026-8", "2026-9", "2026-10"]);
    // La próxima (1-nov) ya cae en la pausa → sin fecha.
    assert.equal(dcaNextDate(start, oct15, pauses), null);
  });

  it("al reanudar, la siguiente aportación vuelve a contar", () => {
    const pauses: DcaPause[] = [{ from: L(2026, 10, 1), to: L(2026, 10, 20, 9) }];
    const oct20 = new Date(2026, 9, 20, 10);
    const next = dcaNextDate(start, oct20, pauses)!;
    // 1-nov-2026 es domingo → lunes 2.
    assert.equal(next.getMonth(), 10);
    assert.equal(next.getDate(), 2);
  });

  it("la próxima fecha respeta el día de los planes de mediados de mes", () => {
    const next = dcaNextDate(L(2026, 8, 16), new Date(2026, 9, 10))!;
    assert.equal(next.getMonth(), 9);
    assert.equal(next.getDate(), 16);
  });
});

describe("toDcaPauses / activeDcaPause", () => {
  it("descarta entradas mal formadas y normaliza `to`", () => {
    const raw = [
      { from: "2026-10-01T00:00:00.000Z" },
      { from: "no-es-fecha", to: null },
      null,
      { from: "2026-08-01T00:00:00.000Z", to: "2026-08-20T00:00:00.000Z" },
    ];
    const p = toDcaPauses(raw);
    assert.equal(p.length, 2);
    assert.equal(p[0].to, null);
    assert.equal(activeDcaPause(p), p[0]);
  });

  it("JSON nulo o no array → sin pausas", () => {
    assert.deepEqual(toDcaPauses(null), []);
    assert.deepEqual(toDcaPauses({}), []);
    assert.equal(activeDcaPause([]), null);
  });
});
