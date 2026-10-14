import "server-only";
import { getCatastroData } from "@/lib/catastro";
import { getMivauTables } from "@/lib/mivau";
import { lookupPricePerM2, trendIndex } from "@/lib/mivauParse";
import { blendValuation, type AppraisalDetail, type BlendRef } from "@/lib/valuationBlend";
import { pricePerM2 } from "@/data/pricePerM2";

export type Appraisal = {
  surfaceM2: number;
  province: string;
  municipality: string;
  address: string;
  pricePerM2: number; // €/m² medio del MIVAU (nivel informativo)
  value: number;
  /** Resumen legible de cómo se calculó `value`. */
  source: string;
  detail: AppraisalDetail;
};

/**
 * Estimate a property's market value from its cadastral reference.
 * Surface (m²) and location come from Catastro; the market level and trend from
 * the MIVAU (municipio, o provincia si no hay dato). With user references
 * (tasación, valor de referencia, Notariado, valoradores online…) the value is a
 * weighted average of those, each brought to today with the MIVAU trend — see
 * `valuationBlend.ts`. If the ministry is down, the fixed table in
 * `pricePerM2` is the last resort. Returns null when the reference can't be resolved.
 */
export async function computeAppraisal(
  refCat: string,
  refs: BlendRef[] = [],
): Promise<Appraisal | null> {
  const data = await getCatastroData(refCat);
  if (!data) return null;

  const loc = {
    province: data.province,
    municipality: data.municipality,
    builtYear: data.builtYear,
  };
  const tables = await getMivauTables();
  const market = tables ? lookupPricePerM2(tables, loc) : null;
  const ppm2 = market?.pricePerM2 ?? pricePerM2(data.province);
  const mivauSource =
    market?.source ?? `Tabla fija aproximada · ${data.province} (MIVAU no disponible)`;

  const blend = blendValuation({
    refs,
    mivau: { value: data.surfaceM2 * ppm2, source: mivauSource },
    indexFor: (date) => {
      const t = tables ? trendIndex(tables, loc, date) : null;
      if (!t) return null;
      const place = t.level === "municipio" ? data.municipality : data.province;
      return { factor: t.factor, note: `MIVAU ${place} ${t.from}→${t.to}` };
    },
  });

  return {
    surfaceM2: data.surfaceM2,
    province: data.province,
    municipality: data.municipality,
    address: data.address,
    pricePerM2: ppm2,
    value: Math.round(blend.value),
    source: blend.summary,
    detail: blend.detail,
  };
}
