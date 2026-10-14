import "server-only";
import { parseMunicipal, parseProvincial, type MivauTables } from "@/lib/mivauParse";

// Estadística oficial "Valor tasado de la vivienda" del Ministerio de Vivienda y
// Agenda Urbana (MIVAU), publicada trimestralmente en su boletín online:
//   https://apps.fomento.gob.es/boletinonline2/?nivel=2&orden=35000000
// Tabla 4 → valor tasado medio de vivienda libre de los municipios >25.000 hab.
// Tabla 1 → valor tasado medio de vivienda libre por comunidad y provincia.
// Unidad: €/m². Se leen las series de los últimos años, así que al publicar el
// ministerio un trimestre nuevo la tasación (nivel y tendencia) se actualiza sola.
const BASE = "https://apps.fomento.gob.es/boletinonline2/sedal";
const MUNICIPAL_URL = `${BASE}/35103500.XLS`;
const PROVINCIAL_URL = `${BASE}/35101000.XLS`;

const TTL_MS = 12 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 30_000;

async function download(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url, {
    cache: "no-store",
    headers: { "User-Agent": "Mozilla/5.0 (TrackFinance)" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`MIVAU: HTTP ${res.status} en ${url}`);
  return res.arrayBuffer();
}

// ── Caché en memoria ─────────────────────────────────────
// Sólo se descarga al tasar (cron diario, botón "actualizar", alta/edición de un
// inmueble o de una referencia); el panel lee el valor ya guardado. Si una
// descarga falla se sigue usando la última tabla buena en lugar de dejar sin precio.

let cache: { tables: MivauTables; at: number } | null = null;
let inflight: Promise<MivauTables | null> | null = null;

export async function getMivauTables(): Promise<MivauTables | null> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.tables;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const [munBuf, provBuf] = await Promise.all([
        download(MUNICIPAL_URL),
        download(PROVINCIAL_URL),
      ]);
      const mun = parseMunicipal(munBuf);
      const prov = parseProvincial(provBuf);
      const tables: MivauTables = {
        municipalLatest: mun.latest,
        provincialLatest: prov.latest,
        municipal: mun.municipal,
        provincial: prov.provincial,
      };
      cache = { tables, at: Date.now() };
      return tables;
    } catch (err) {
      console.warn("[mivau] no se pudieron cargar las tablas:", err);
      return cache?.tables ?? null;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
