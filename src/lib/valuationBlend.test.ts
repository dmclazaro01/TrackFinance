import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { blendValuation, dataDates, CATASTRO_VR_FACTOR, type BlendRef } from "./valuationBlend";

const NOW = new Date("2026-09-28T12:00:00Z");
const mivau = { value: 200_634, source: "MIVAU · SALAMANCA (municipio, >5 años) · 2T 2026" };
const flat = () => ({ factor: 1, note: "MIVAU SALAMANCA 2T 2026→2T 2026" });
const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

describe("blendValuation", () => {
  it("sin referencias usa la media del MIVAU", () => {
    const r = blendValuation({ refs: [], indexFor: flat, mivau, now: NOW });
    assert.equal(r.value, 200_634);
    assert.equal(r.detail.method, "mivau");
    assert.equal(r.summary, mivau.source);
  });

  it("con una tasación: su valor indexado, y el MIVAU sólo informativo", () => {
    const refs: BlendRef[] = [{ kind: "TASACION", label: null, value: 131_000, date: "2026-03-15" }];
    const r = blendValuation({
      refs,
      indexFor: () => ({ factor: 1.031, note: "MIVAU SALAMANCA 1T 2026→2T 2026" }),
      mivau,
      now: NOW,
    });
    assert.ok(close(r.value, 131_000 * 1.031));
    assert.equal(r.detail.method, "media-ponderada");
    const m = r.detail.components.find((c) => c.kind === "MIVAU")!;
    assert.equal(m.share, 0);
    assert.match(r.summary, /1 referencia/);
    assert.match(r.summary, /1T 2026→2T 2026/);
  });

  it("el valor de referencia del Catastro se divide entre 0,9", () => {
    const refs: BlendRef[] = [{ kind: "CATASTRO_VR", label: null, value: 90_000, date: "2026-09-01" }];
    const r = blendValuation({ refs, indexFor: flat, mivau, now: NOW });
    assert.ok(close(r.value, 90_000 / CATASTRO_VR_FACTOR));
  });

  it("pondera por fiabilidad: tasación 1 frente a valorador online 0,3", () => {
    const refs: BlendRef[] = [
      { kind: "TASACION", label: null, value: 130_000, date: "2026-09-28" },
      { kind: "ONLINE", label: "Idealista", value: 170_000, date: "2026-09-28" },
    ];
    const r = blendValuation({ refs, indexFor: flat, mivau, now: NOW });
    assert.ok(close(r.value, (130_000 * 1 + 170_000 * 0.3) / 1.3));
    const online = r.detail.components.find((c) => c.kind === "ONLINE")!;
    assert.equal(online.label, "Idealista");
    assert.ok(close(online.share, 0.3 / 1.3));
  });

  it("una referencia de hace 12 meses pesa la mitad", () => {
    const refs: BlendRef[] = [
      { kind: "TASACION", label: null, value: 100_000, date: "2026-09-28T12:00:00Z" },
      { kind: "TASACION", label: null, value: 200_000, date: "2025-09-28T12:00:00Z" },
    ];
    const r = blendValuation({ refs, indexFor: flat, mivau, now: NOW });
    const old = r.detail.components.find((c) => c.original === 200_000)!;
    // 12 meses ≈ 365,25 días; tolerancia por la duración media del mes.
    assert.ok(Math.abs(old.share - 1 / 3) < 0.01, `share=${old.share}`);
  });

  it("sin serie de tendencia no indexa (factor 1)", () => {
    const refs: BlendRef[] = [{ kind: "TASACION", label: null, value: 131_000, date: "2026-03-15" }];
    const r = blendValuation({ refs, indexFor: () => null, mivau, now: NOW });
    assert.equal(r.value, 131_000);
    assert.equal(r.detail.components[0].trend, null);
  });

  // Mercado que sube un 2 % por trimestre hasta el 2T 2026 (índice desde `d`).
  const rising = (d: Date) => {
    const q = d.getFullYear() * 4 + Math.floor(d.getMonth() / 3);
    const latest = 2026 * 4 + 1;
    return { factor: Math.pow(1.02, Math.max(0, latest - q)), note: `desde ${d.getFullYear()}` };
  };
  const falling = (d: Date) => ({ factor: 1 / rising(d).factor, note: "baja" });

  it("valor de referencia: indexa desde 2025 con el trimestre más prudente (el último)", () => {
    const refs: BlendRef[] = [{ kind: "CATASTRO_VR", label: null, value: 90_000, date: "2026-09-28" }];
    const r = blendValuation({ refs, indexFor: rising, mivau, now: NOW });
    // Candidatos 1T/2T/3T 2025 → el 3T (jul-2025) es el que menos sube: 3 trimestres.
    assert.ok(close(r.value, (90_000 / CATASTRO_VR_FACTOR) * Math.pow(1.02, 3)));
    assert.match(r.detail.components[0].assumption!, /compraventas de 2025/);
  });

  it("con el mercado a la baja el supuesto prudente es el más antiguo", () => {
    const refs: BlendRef[] = [{ kind: "CATASTRO_VR", label: null, value: 90_000, date: "2026-09-28" }];
    const r = blendValuation({ refs, indexFor: falling, mivau, now: NOW });
    // 1T 2025 → 5 trimestres de caída.
    assert.ok(close(r.value, (90_000 / CATASTRO_VR_FACTOR) / Math.pow(1.02, 5)));
  });

  it("Notariado al alza: el punto más reciente (sin subida añadida)", () => {
    const refs: BlendRef[] = [{ kind: "NOTARIADO", label: null, value: 150_000, date: "2026-09-28" }];
    const r = blendValuation({ refs, indexFor: rising, mivau, now: NOW });
    assert.ok(close(r.value, 150_000));
  });

  it("tasación y valoradores online no cambian de fecha", () => {
    const d = new Date("2026-03-15");
    assert.deepEqual(dataDates("TASACION", d), [d]);
    assert.deepEqual(dataDates("ONLINE", d), [d]);
    assert.equal(dataDates("CATASTRO_VR", d).length, 3);
    assert.equal(dataDates("NOTARIADO", d).length, 5);
  });
});
