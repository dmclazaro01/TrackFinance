import * as XLSX from "xlsx";

// Lectura pura (sin red ni caché) de las tablas "Valor tasado de la vivienda"
// del MIVAU. La descarga y la caché viven en `mivau.ts` (server-only); aquí sólo
// hay funciones deterministas para poder testearlas.

export type MunicipalPrice = {
  /** Vivienda libre hasta 5 años de antigüedad. */
  recent: number | null;
  /** Vivienda libre con más de 5 años de antigüedad. */
  older: number | null;
  total: number | null;
};

/** Trimestre como entero consecutivo: año × 4 + (trimestre − 1). */
export type QuarterIndex = number;

export type MivauTables = {
  /** Trimestre más reciente de la tabla municipal / provincial. */
  municipalLatest: QuarterIndex;
  provincialLatest: QuarterIndex;
  /** Clave `${provincia}|${municipio}` (o `~${municipio}` si el nombre es
   *  único en España) → serie trimestral. */
  municipal: Map<string, Map<QuarterIndex, MunicipalPrice>>;
  /** Provincia (o comunidad) normalizada → serie trimestral de €/m². */
  provincial: Map<string, Map<QuarterIndex, number>>;
};

export const quarterOf = (year: number, quarter: number): QuarterIndex =>
  year * 4 + (quarter - 1);

export function quarterOfDate(d: Date): QuarterIndex {
  return quarterOf(d.getFullYear(), Math.floor(d.getMonth() / 3) + 1);
}

export function quarterLabel(q: QuarterIndex): string {
  return `${(q % 4) + 1}T ${Math.floor(q / 4)}`;
}

// ── Normalización de topónimos ───────────────────────────
// El MIVAU pospone el artículo ("Coruña (A)", "Ejido (El)", "Balears (Illes)") y
// usa nombres bilingües con "/" ("Alicante/Alacant"); el Catastro lo antepone
// ("A CORUÑA", "ILLES BALEARS") y va en mayúsculas sin tildes. Ambos lados se
// reducen a las mismas claves: sin tildes, sin paréntesis, sin artículo inicial
// y sólo letras/dígitos. Un nombre puede dar varias claves (una por idioma).

const LEADING_ARTICLE =
  /^(EL|LA|LOS|LAS|LO|L|A|O|AS|OS|ELS|LES|ES|SES|SA|ILLES|ILLA)\s+/;

export function placeKeys(raw: string): string[] {
  const base = raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .trim();
  const keys = new Set<string>();
  for (const part of [base, ...base.split("/")]) {
    const k = part
      .trim()
      .replace(/^L'\s*/, "")
      .replace(LEADING_ARTICLE, "")
      .replace(/[^A-Z0-9]/g, "");
    if (k) keys.add(k);
  }
  return [...keys];
}

// ── Lectura de las hojas ─────────────────────────────────

type Row = unknown[];

function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : null;
  const n = Number(String(v ?? "").trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null; // "n.r" (no representativo) → null
}

const cell = (v: unknown) => String(v ?? "").trim();

function sheetRows(wb: XLSX.WorkBook, name: string): Row[] {
  return XLSX.utils.sheet_to_json<Row>(wb.Sheets[name], {
    header: 1,
    raw: true,
    defval: "",
  });
}

/** Años de histórico que se leen: más que suficiente para indexar
 *  valoraciones (las antiguas apenas pesan) y mantiene el parseo rápido. */
const HISTORY_YEARS = 6;

function pushSeries<V>(map: Map<string, Map<QuarterIndex, V>>, key: string, q: QuarterIndex, v: V) {
  let s = map.get(key);
  if (!s) map.set(key, (s = new Map()));
  s.set(q, v);
}

/** Una hoja trimestral de la Tabla 4 → filas (provincia, municipio, precio). */
function parseMunicipalSheet(rows: Row[]) {
  // Cabecera: fila con "Provincia" y "Municipio"; la siguiente lleva las
  // columnas de antigüedad. El primer bloque es el valor tasado; el segundo, el
  // número de tasaciones (repite etiquetas), así que se toma la primera aparición.
  const h = rows.findIndex(
    (r) => r.some((c) => /^provincia$/i.test(cell(c))) && r.some((c) => /^municipio$/i.test(cell(c))),
  );
  if (h < 0) return null;
  const provCol = rows[h].findIndex((c) => /^provincia$/i.test(cell(c)));
  const munCol = rows[h].findIndex((c) => /^municipio$/i.test(cell(c)));
  const sub = rows[h + 1] ?? [];
  const recentCol = sub.findIndex((c) => /^hasta cinco/i.test(cell(c)));
  const olderCol = sub.findIndex((c) => /m.s de cinco/i.test(cell(c)));
  const totalCol = sub.findIndex((c) => /^total$/i.test(cell(c)));
  if (totalCol < 0) return null;

  const out: { province: string; name: string; price: MunicipalPrice }[] = [];
  let province = "";
  for (const r of rows.slice(h + 2)) {
    if (cell(r[provCol])) province = cell(r[provCol]);
    const name = cell(r[munCol]);
    if (!name || !province) continue;
    const price: MunicipalPrice = {
      recent: recentCol >= 0 ? toNumber(r[recentCol]) : null,
      older: olderCol >= 0 ? toNumber(r[olderCol]) : null,
      total: toNumber(r[totalCol]),
    };
    if (price.recent == null && price.older == null && price.total == null) continue;
    out.push({ province, name, price });
  }
  return out;
}

/** Tabla 4: valor tasado de los municipios >25.000 hab., una hoja por trimestre. */
export function parseMunicipal(buf: ArrayBuffer | Uint8Array) {
  const wb = XLSX.read(buf, { type: "array" });
  const sheets = wb.SheetNames.flatMap((name) => {
    const m = name.trim().match(/^T([1-4])A(\d{4})$/i);
    return m ? [{ name, q: quarterOf(Number(m[2]), Number(m[1])) }] : [];
  });
  if (sheets.length === 0) throw new Error("MIVAU: no hay hojas trimestrales en la tabla municipal");
  const latest = Math.max(...sheets.map((s) => s.q));

  const municipal = new Map<string, Map<QuarterIndex, MunicipalPrice>>();
  for (const { name, q } of sheets) {
    if (q < latest - HISTORY_YEARS * 4) continue;
    const rows = parseMunicipalSheet(sheetRows(wb, name));
    if (!rows) {
      if (q === latest) throw new Error("MIVAU: cabecera municipal no encontrada");
      continue; // hoja antigua con otro formato: se ignora
    }
    // Nombres repetidos entre provincias no pueden resolverse sin provincia.
    const seen = new Map<string, number>();
    for (const r of rows) for (const mk of placeKeys(r.name)) seen.set(mk, (seen.get(mk) ?? 0) + 1);
    for (const r of rows) {
      for (const mk of placeKeys(r.name)) {
        for (const pk of placeKeys(r.province)) pushSeries(municipal, `${pk}|${mk}`, q, r.price);
        if (seen.get(mk) === 1) pushSeries(municipal, `~${mk}`, q, r.price);
      }
    }
  }
  const hasLatest = [...municipal.values()].some((s) => s.has(latest));
  if (!hasLatest) throw new Error("MIVAU: tabla municipal vacía");
  return { latest, municipal };
}

/** Una hoja de la Tabla 1 ("2023, 2024, 2025, 2026"): columnas → trimestres. */
function parseProvincialSheet(rows: Row[]) {
  const nat = rows.findIndex((r) => r.some((c) => /^total nacional$/i.test(cell(c))));
  if (nat < 0) return null;
  const nameCol = rows[nat].findIndex((c) => /^total nacional$/i.test(cell(c)));
  const head = rows.slice(0, nat);

  // Las columnas de "Variación" van al final y no son datos.
  let varCol = rows[nat].length;
  for (const r of head) {
    const i = r.findIndex((c) => /^variaci/i.test(cell(c)));
    if (i >= 0) varCol = Math.min(varCol, i);
  }
  // Fila de años ("Año 2026" al inicio de cada bloque, celdas combinadas) y
  // fila de trimestres ("1º", "2º", …).
  const yearRow = head.find((r) => r.some((c) => /a.o\s+\d{4}/i.test(cell(c))));
  const qRow = head.find((r) => r.filter((c) => /^[1-4]\s*[º°ªo]?$/.test(cell(c))).length >= 2);
  if (!yearRow || !qRow) return null;

  const cols: { col: number; q: QuarterIndex }[] = [];
  let year = 0;
  for (let c = nameCol + 1; c < varCol; c++) {
    const y = cell(yearRow[c]).match(/a.o\s+(\d{4})/i);
    if (y) year = Number(y[1]);
    const qm = cell(qRow[c]).match(/^([1-4])/);
    if (year && qm) cols.push({ col: c, q: quarterOf(year, Number(qm[1])) });
  }

  const out: { label: string; values: Map<QuarterIndex, number> }[] = [];
  for (const r of rows.slice(nat)) {
    const label = cell(r[nameCol]);
    if (!label) continue;
    const values = new Map<QuarterIndex, number>();
    for (const { col, q } of cols) {
      const v = toNumber(r[col]);
      if (v != null) values.set(q, v);
    }
    if (values.size) out.push({ label, values });
  }
  return out;
}

/** Tabla 1: valor tasado por comunidad y provincia (series trimestrales). */
export function parseProvincial(buf: ArrayBuffer | Uint8Array) {
  const wb = XLSX.read(buf, { type: "array" });
  const provincial = new Map<string, Map<QuarterIndex, number>>();
  let latest = 0;
  const minYear = new Date().getFullYear() - HISTORY_YEARS - 1;
  for (const name of wb.SheetNames) {
    const years = (name.match(/\d{4}/g) ?? []).map(Number);
    if (years.length && Math.max(...years) < minYear) continue;
    const rows = parseProvincialSheet(sheetRows(wb, name));
    if (!rows) continue;
    for (const { label, values } of rows) {
      for (const k of placeKeys(label)) {
        // Cada provincia aparece en varias hojas (bloques de 4 años): se fusiona
        // su serie; ante un trimestre repetido manda la primera lectura.
        for (const [q, v] of values) {
          const series = provincial.get(k);
          if (!series?.has(q)) pushSeries(provincial, k, q, v);
        }
      }
      for (const q of values.keys()) latest = Math.max(latest, q);
    }
  }
  if (!latest) throw new Error("MIVAU: tabla provincial sin datos");
  return { latest, provincial };
}

// ── Consulta ─────────────────────────────────────────────

export type Location = { province: string; municipality: string; builtYear: number | null };

type Band = "recent" | "older" | "total";

/** Franja de antigüedad que corresponde al inmueble. */
function bandFor(builtYear: number | null, currentYear: number): Band {
  if (!builtYear) return "total";
  return currentYear - builtYear <= 5 ? "recent" : "older";
}

const BAND_LABEL: Record<Band, string> = { recent: "≤5 años", older: ">5 años", total: "total" };

/** Serie del municipio (con o sin provincia), o undefined si no tiene dato. */
function municipalSeries(t: MivauTables, loc: Location) {
  const munKeys = placeKeys(loc.municipality);
  for (const pk of placeKeys(loc.province)) {
    for (const mk of munKeys) {
      const s = t.municipal.get(`${pk}|${mk}`);
      if (s) return s;
    }
  }
  for (const mk of munKeys) {
    const s = t.municipal.get(`~${mk}`);
    if (s) return s;
  }
  return undefined;
}

function provincialSeries(t: MivauTables, loc: Location) {
  for (const pk of placeKeys(loc.province)) {
    const s = t.provincial.get(pk);
    if (s) return s;
  }
  return undefined;
}

export type MarketPrice = {
  pricePerM2: number;
  level: "municipio" | "provincia";
  period: string;
  /** Texto legible, p. ej. "MIVAU · Salamanca (municipio, >5 años) · 2T 2026". */
  source: string;
};

/**
 * €/m² de tasación del último trimestre para una ubicación del Catastro.
 * Prioridad: municipio (columna según antigüedad si se conoce el año) → total
 * del municipio → provincia. `null` si no hay dato.
 */
export function lookupPricePerM2(
  t: MivauTables,
  loc: Location,
  currentYear = new Date().getFullYear(),
): MarketPrice | null {
  const mun = municipalSeries(t, loc)?.get(t.municipalLatest);
  if (mun) {
    const band = bandFor(loc.builtYear, currentYear);
    let price = mun[band];
    let used: Band = band;
    if (price == null) {
      price = mun.total ?? mun.older ?? mun.recent;
      used = "total";
    }
    if (price != null) {
      const period = quarterLabel(t.municipalLatest);
      return {
        pricePerM2: price,
        level: "municipio",
        period,
        source: `MIVAU · ${loc.municipality} (municipio, ${BAND_LABEL[used]}) · ${period}`,
      };
    }
  }
  const price = provincialSeries(t, loc)?.get(t.provincialLatest);
  if (price != null) {
    const period = quarterLabel(t.provincialLatest);
    return {
      pricePerM2: price,
      level: "provincia",
      period,
      source: `MIVAU · ${loc.province} (provincia) · ${period}`,
    };
  }
  return null;
}

/** Trimestres de la media móvil: el dato trimestral de un municipio mediano se
 *  basa en unos cientos de tasaciones y salta ±5 %; la media anual lo suaviza. */
const SMOOTH_QUARTERS = 4;

function smoothedAt(values: (q: QuarterIndex) => number | null, q: QuarterIndex): number | null {
  const xs: number[] = [];
  for (let i = 0; i < SMOOTH_QUARTERS; i++) {
    const v = values(q - i);
    if (v != null) xs.push(v);
  }
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

export type TrendIndex = {
  /** Multiplicador: valor de hoy ≈ valor en `from` × factor. */
  factor: number;
  from: string;
  to: string;
  level: "municipio" | "provincia";
};

/**
 * Evolución del mercado entre la fecha de una valoración y el último trimestre
 * publicado, con la media móvil de 4 trimestres del municipio (misma franja de
 * antigüedad) o, si no hay serie municipal, de la provincia. `null` si no se
 * puede calcular; factor 1 si la valoración es posterior al último dato.
 */
export function trendIndex(
  t: MivauTables,
  loc: Location,
  from: Date,
  currentYear = new Date().getFullYear(),
): TrendIndex | null {
  const fromQ = quarterOfDate(from);

  const mun = municipalSeries(t, loc);
  if (mun) {
    const latest = t.municipalLatest;
    const band = bandFor(loc.builtYear, currentYear);
    // Si la franja propia tiene huecos se usa el total, igual en ambos extremos.
    for (const b of [band, "total"] as Band[]) {
      const at = (q: QuarterIndex) => mun.get(q)?.[b] ?? null;
      const end = smoothedAt(at, latest);
      const start = smoothedAt(at, Math.min(fromQ, latest));
      if (end != null && start != null) {
        return {
          factor: fromQ >= latest ? 1 : end / start,
          from: quarterLabel(Math.min(fromQ, latest)),
          to: quarterLabel(latest),
          level: "municipio",
        };
      }
    }
  }

  const prov = provincialSeries(t, loc);
  if (prov) {
    const latest = t.provincialLatest;
    const at = (q: QuarterIndex) => prov.get(q) ?? null;
    const end = smoothedAt(at, latest);
    const start = smoothedAt(at, Math.min(fromQ, latest));
    if (end != null && start != null) {
      return {
        factor: fromQ >= latest ? 1 : end / start,
        from: quarterLabel(Math.min(fromQ, latest)),
        to: quarterLabel(latest),
        level: "provincia",
      };
    }
  }
  return null;
}
