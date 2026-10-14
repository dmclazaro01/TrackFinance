import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import {
  placeKeys,
  parseMunicipal,
  parseProvincial,
  lookupPricePerM2,
  trendIndex,
  quarterOf,
  quarterLabel,
  type MivauTables,
  type MunicipalPrice,
} from "./mivauParse";

/** Libro con varias hojas a partir de matrices (fila = array de celdas). */
function book(sheets: Record<string, unknown[][]>): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
  }
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as Uint8Array;
}

const share = (a: string, b: string) => placeKeys(a).some((k) => placeKeys(b).includes(k));
const Q = quarterOf;

// Estructura de la Tabla 4 del MIVAU (municipios >25.000 hab.).
function municipalSheet(rows: unknown[][]): unknown[][] {
  return [
    [],
    ["", "Tabla 4."],
    ["", "Valor tasado medio de vivienda libre de los municipios mayores de 25.000 habitantes."],
    ["", "Unidad: euros/m2"],
    ["", "Provincia", "Municipio", "Valor tasado de vivienda", "", "", "", "Número de tasaciones", "", ""],
    ["", "", "", "Hasta cinco años", "Con más de cinco años", "Total", "", "Hasta cinco años", "Con más de cinco años", "Total"],
    ["", "", "", "de antigüedad", "de antigüedad", "", "", "de antigüedad", "de antigüedad", ""],
    ...rows,
    ["", "Fuente: Ministerio de Vivienda y Agenda Urbana"],
  ];
}

describe("placeKeys — MIVAU vs Catastro", () => {
  it("artículo pospuesto vs antepuesto", () => {
    assert.ok(share("Coruña (A)", "A CORUÑA"));
    assert.ok(share("Ejido (El)", "EL EJIDO"));
    assert.ok(share("Palmas (Las)", "LAS PALMAS"));
    assert.ok(share("Balears (Illes)", "ILLES BALEARS"));
    assert.ok(share("Hospitalet de Llobregat (L')", "L'HOSPITALET DE LLOBREGAT"));
  });

  it("nombres bilingües con barra", () => {
    assert.ok(share("Alicante/Alacant", "ALICANTE"));
    assert.ok(share("Araba/Álava", "ARABA/ALAVA"));
    assert.ok(share("Castellón/Castelló", "CASTELLON"));
  });

  it("comunidades uniprovinciales", () => {
    assert.ok(share("Madrid (Comunidad de)", "MADRID"));
    assert.ok(share("Rioja (La)", "LA RIOJA"));
  });

  it("no confunde municipios distintos", () => {
    assert.ok(!share("Salamanca", "SANTANDER"));
    assert.ok(!share("Castro-Urdiales", "CASTRO"));
  });
});

describe("parseMunicipal", () => {
  const buf = book({
    // Orden de pestañas desordenado a propósito.
    T2A2026: municipalSheet([
      ["", "Salamanca", "Salamanca", "n.r", "2134.4", "2134.7", "", 19, 395, 414],
      ["", "Almería", "Almería", 2397.6, 1769.2, 1796.4, "", 88, 635, 723],
      ["", "", "Ejido (El)", "n.r", 1360.8, 1371.6, "", 20, 352, 372],
    ]),
    T1A2026: municipalSheet([
      ["", "Salamanca", "Salamanca", "n.r", 2166.5, 2165.6, "", 1, 1, 2],
    ]),
  });
  const mun = parseMunicipal(buf);
  const sal = mun.municipal.get("SALAMANCA|SALAMANCA")!;

  it("detecta el último trimestre y guarda la serie de todos", () => {
    assert.equal(mun.latest, Q(2026, 2));
    assert.equal(quarterLabel(mun.latest), "2T 2026");
    assert.equal(sal.get(Q(2026, 2))?.older, 2134.4);
    assert.equal(sal.get(Q(2026, 1))?.older, 2166.5);
  });

  it("arrastra la provincia a las filas sin ella y trata n.r como sin dato", () => {
    const ejido = mun.municipal.get("ALMERIA|EJIDO")?.get(Q(2026, 2));
    assert.deepEqual(ejido, { recent: null, older: 1360.8, total: 1371.6 });
  });

  it("acepta números guardados como texto", () => {
    assert.equal(sal.get(Q(2026, 2))?.total, 2134.7);
  });

  it("indexa también por nombre si es único en España", () => {
    assert.ok(mun.municipal.has("~EJIDO"));
  });

  it("no mete la fila de fuente como municipio", () => {
    assert.ok(![...mun.municipal.keys()].some((k) => k.includes("FUENTE")));
  });
});

describe("parseProvincial", () => {
  const header = (y1: string, y2: string) => [
    ["", "Tabla 1"],
    ["", "Valor tasado medio de vivienda libre"],
    ["", "", `Año ${y1}`, "", "", "", `Año ${y2}`, "", "", "", "Variación", ""],
    ["", "", "(trimestre)", "", "", "", "(trimestre)", "", "", "", "", ""],
    ["", "", "1º", "2º", "3º", "4º", "1º ", "2º", "3º", "4º", "Trimestral", "Anual"],
  ];
  const buf = book({
    "2025, 2026": [
      ...header("2025", "2026"),
      // 2026 sólo tiene hasta el 2º trimestre.
      ["", "TOTAL NACIONAL", 2033.4, 2093.5, 2153.4, 2230, 2315.7, 2355, "", "", 1.7, 12.5],
      ["", "Salamanca         ", 1271.9, 1323.6, 1349.1, 1391.7, 1473.8, 1503.5, "", "", 2, 13.6],
      ["", "Madrid (Comunidad de)", 3476.6, 3630.9, 3732.5, 3902.3, 4047.5, 4089.6, "", "", 1, 12.6],
    ],
  });
  const prov = parseProvincial(buf);

  it("detecta el último trimestre con datos (ignora columnas vacías y «Variación»)", () => {
    assert.equal(prov.latest, Q(2026, 2));
    assert.equal(prov.provincial.get("SALAMANCA")?.get(Q(2026, 2)), 1503.5);
    assert.equal(prov.provincial.get("MADRID")?.get(Q(2026, 2)), 4089.6);
  });

  it("asigna cada columna a su año y trimestre", () => {
    assert.equal(prov.provincial.get("SALAMANCA")?.get(Q(2025, 1)), 1271.9);
    assert.equal(prov.provincial.get("SALAMANCA")?.get(Q(2025, 4)), 1391.7);
    assert.equal(prov.provincial.get("SALAMANCA")?.has(Q(2026, 3)), false);
  });
});

// Tablas de ejemplo con la serie real de Salamanca capital (>5 años) 2025–2026.
function tables(): MivauTables {
  const sal = new Map<number, MunicipalPrice>([
    [Q(2025, 1), { recent: null, older: 1792.6, total: 1794.1 }],
    [Q(2025, 2), { recent: null, older: 1887.2, total: 1889.2 }],
    [Q(2025, 3), { recent: null, older: 1932.8, total: 1933.0 }],
    [Q(2025, 4), { recent: null, older: 2010.6, total: 2011.6 }],
    [Q(2026, 1), { recent: null, older: 2166.5, total: 2165.6 }],
    [Q(2026, 2), { recent: null, older: 2134.4, total: 2134.7 }],
  ]);
  const mad = new Map<number, MunicipalPrice>([
    [Q(2026, 2), { recent: 6205.3, older: 5395, total: 5418.4 }],
  ]);
  return {
    municipalLatest: Q(2026, 2),
    provincialLatest: Q(2026, 2),
    municipal: new Map([
      ["SALAMANCA|SALAMANCA", sal],
      ["~SALAMANCA", sal],
      ["MADRID|MADRID", mad],
    ]),
    provincial: new Map([
      [
        "SALAMANCA",
        new Map([
          [Q(2025, 1), 1271.9],
          [Q(2025, 2), 1323.6],
          [Q(2025, 3), 1349.1],
          [Q(2025, 4), 1391.7],
          [Q(2026, 1), 1473.8],
          [Q(2026, 2), 1503.5],
        ]),
      ],
      ["MADRID", new Map([[Q(2026, 2), 4089.6]])],
    ]),
  };
}

describe("lookupPricePerM2", () => {
  const t = tables();

  it("municipio con más de 5 años usa esa columna", () => {
    const r = lookupPricePerM2(t, { province: "SALAMANCA", municipality: "SALAMANCA", builtYear: 1991 }, 2026);
    assert.equal(r?.pricePerM2, 2134.4);
    assert.equal(r?.level, "municipio");
    assert.match(r!.source, />5 años/);
  });

  it("vivienda nueva usa la columna de ≤5 años si existe", () => {
    const r = lookupPricePerM2(t, { province: "MADRID", municipality: "MADRID", builtYear: 2023 }, 2026);
    assert.equal(r?.pricePerM2, 6205.3);
  });

  it("vivienda nueva sin dato ≤5 años cae al total del municipio", () => {
    const r = lookupPricePerM2(t, { province: "SALAMANCA", municipality: "SALAMANCA", builtYear: 2024 }, 2026);
    assert.equal(r?.pricePerM2, 2134.7);
    assert.match(r!.source, /total/);
  });

  it("municipio pequeño (no está en la tabla) usa la provincia", () => {
    const r = lookupPricePerM2(t, { province: "SALAMANCA", municipality: "BEJAR", builtYear: 1980 }, 2026);
    assert.equal(r?.pricePerM2, 1503.5);
    assert.equal(r?.level, "provincia");
  });

  it("devuelve null si no hay municipio ni provincia", () => {
    const r = lookupPricePerM2(t, { province: "ATLANTIS", municipality: "X", builtYear: null }, 2026);
    assert.equal(r, null);
  });
});

describe("trendIndex — media móvil de 4 trimestres", () => {
  const t = tables();
  const sal = { province: "SALAMANCA", municipality: "SALAMANCA", builtYear: 1991 };
  const avg = (...xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

  it("de marzo 2026 (1T) a hoy (2T) con la serie suavizada", () => {
    const r = trendIndex(t, sal, new Date(2026, 2, 15), 2026)!;
    const expected =
      avg(1932.8, 2010.6, 2166.5, 2134.4) / avg(1887.2, 1932.8, 2010.6, 2166.5);
    assert.ok(Math.abs(r.factor - expected) < 1e-9);
    assert.equal(r.from, "1T 2026");
    assert.equal(r.to, "2T 2026");
    assert.equal(r.level, "municipio");
  });

  it("una valoración del último trimestre (o posterior) no se indexa", () => {
    assert.equal(trendIndex(t, sal, new Date(2026, 4, 1), 2026)?.factor, 1);
    assert.equal(trendIndex(t, sal, new Date(2026, 8, 1), 2026)?.factor, 1);
  });

  it("al principio de la serie usa los trimestres disponibles", () => {
    const r = trendIndex(t, sal, new Date(2025, 0, 10), 2026)!;
    assert.ok(Math.abs(r.factor - avg(1932.8, 2010.6, 2166.5, 2134.4) / 1792.6) < 1e-9);
  });

  it("municipio sin serie usa la de la provincia", () => {
    const r = trendIndex(t, { ...sal, municipality: "BEJAR" }, new Date(2026, 1, 1), 2026)!;
    assert.equal(r.level, "provincia");
    assert.ok(r.factor > 1);
  });

  it("null si no hay ninguna serie", () => {
    assert.equal(
      trendIndex(t, { province: "ATLANTIS", municipality: "X", builtYear: null }, new Date(2026, 0, 1), 2026),
      null,
    );
  });
});
