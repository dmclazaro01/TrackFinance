// Media ponderada de valoraciones de referencia de un inmueble (pura, sin red).
//
// La media del MIVAU es la de todo el municipio: sirve para la TENDENCIA del
// mercado, pero su nivel ignora el barrio, la planta y el estado de la vivienda
// y puede desviarse mucho de un piso concreto. Por eso:
//   · Sin referencias → valor = m² × €/m² del MIVAU (lo único disponible).
//   · Con referencias → cada una se lleva a valor de mercado de hoy con el índice
//     del MIVAU (su evolución desde la fecha de la referencia) y se promedian con
//     un peso = fiabilidad de la fuente × decaimiento por antigüedad. La media del
//     MIVAU se muestra como dato informativo pero NO entra en la media: ya
//     aporta su tendencia, y su nivel es justo el sesgo que queremos evitar.

export const REF_KINDS = ["TASACION", "CATASTRO_VR", "NOTARIADO", "ONLINE", "OTRO"] as const;
export type RefKind = (typeof REF_KINDS)[number];

export const REF_META: Record<RefKind, { label: string; weight: number; hint: string }> = {
  TASACION: {
    label: "Tasación profesional",
    weight: 1,
    hint: "Tasación hipotecaria u homologada por una sociedad de tasación. Es la referencia que más pesa.",
  },
  CATASTRO_VR: {
    label: "Valor de referencia (Catastro)",
    weight: 0.6,
    hint: "Es un único importe para todo el inmueble, distinto del valor catastral (el de suelo + construcción del recibo del IBI, que no sirve aquí). Se consulta en la Sede del Catastro con tu DNI y su número de soporte, o con Cl@ve. Introdúcelo tal cual: la app lo divide entre 0,9 (el factor de minoración de Hacienda) y, como se calcula con compraventas del año anterior, lo actualiza con la subida del mercado desde entonces, tomando siempre el supuesto más prudente.",
  },
  NOTARIADO: {
    label: "Notariado (compraventas reales)",
    weight: 0.6,
    hint: "€/m² medio de tu código postal o de la zona que dibujes en penotariado.com (precios reales escriturados). Es la media de los últimos 12 meses: la app toma el punto de ese periodo que da el valor más prudente.",
  },
  ONLINE: {
    label: "Valorador online",
    weight: 0.3,
    hint: "Idealista, Unicaja, Fotocasa… Son orientativos, así que pesan poco.",
  },
  OTRO: {
    label: "Otra referencia",
    weight: 0.3,
    hint: "Por ejemplo, un piso similar vendido en tu edificio.",
  },
};

/** Factor de minoración del valor de referencia (Orden HFP/1104/2021). */
export const CATASTRO_VR_FACTOR = 0.9;

/** Una referencia pierde la mitad de su peso cada 12 meses. */
export const HALF_LIFE_MONTHS = 12;

const MONTH_MS = 30.4375 * 24 * 60 * 60 * 1000;

/**
 * Fechas posibles del periodo de precios que refleja una referencia. La fecha
 * que introduce el usuario es la de consulta, pero no todas las fuentes dan
 * precios de ese día:
 *  · Valor de referencia del ejercicio Y: se publica en octubre de Y−1 con
 *    compraventas de Y−1 (el Catastro no dice qué meses) → 1T, 2T o 3T de Y−1.
 *  · Notariado: media de los 12 meses previos a la consulta → cualquier punto
 *    de ese año.
 *  · Resto (tasación, valoradores online…): el precio es del propio día.
 * `blendValuation` indexa con cada fecha posible y se queda con el valor más
 * bajo, de modo que el supuesto es siempre el más prudente, suba o baje el mercado.
 */
export function dataDates(kind: RefKind, date: Date): Date[] {
  if (kind === "CATASTRO_VR") {
    const y = date.getFullYear() - 1;
    return [new Date(y, 0, 1), new Date(y, 3, 1), new Date(y, 6, 1)];
  }
  if (kind === "NOTARIADO") {
    return [12, 9, 6, 3, 0].map(
      (m) => new Date(date.getFullYear(), date.getMonth() - m, date.getDate()),
    );
  }
  return [date];
}

const ASSUMPTION: Partial<Record<RefKind, (date: Date) => string>> = {
  CATASTRO_VR: (d) =>
    `Calculado con compraventas de ${d.getFullYear() - 1}: se toma el trimestre que da el valor más bajo`,
  NOTARIADO: () =>
    "Media de los 12 meses previos: se toma el punto que da el valor más bajo",
};

export type BlendRef = {
  kind: RefKind;
  label: string | null;
  value: number;
  date: string; // ISO
};

export type AppraisalComponent = {
  label: string;
  kind: RefKind | "MIVAU";
  date: string | null;
  /** Valor tal como se introdujo. */
  original: number;
  /** Equivalente de mercado actualizado a hoy (incluye ÷0,9 del valor de referencia). */
  indexed: number;
  /** Índice de tendencia aplicado (1 = sin variación). */
  factor: number;
  /** Peso relativo en la media (0 = sólo informativo). */
  share: number;
  /** Nota del índice, p. ej. "MIVAU Salamanca 1T 2026→2T 2026". */
  trend: string | null;
  /** Supuesto sobre la fecha de los datos, si no es la de consulta. */
  assumption?: string | null;
};

export type AppraisalDetail = {
  method: "media-ponderada" | "mivau";
  components: AppraisalComponent[];
};

export type BlendResult = { value: number; summary: string; detail: AppraisalDetail };

export function blendValuation(args: {
  refs: BlendRef[];
  /** Índice de tendencia desde una fecha hasta hoy, o null si no hay serie. */
  indexFor: (date: Date) => { factor: number; note: string } | null;
  /** Estimación por media del MIVAU (m² × €/m²). */
  mivau: { value: number; source: string };
  now?: Date;
}): BlendResult {
  const now = args.now ?? new Date();
  const mivauComponent = (share: number): AppraisalComponent => ({
    label: args.mivau.source,
    kind: "MIVAU",
    date: null,
    original: args.mivau.value,
    indexed: args.mivau.value,
    factor: 1,
    share,
    trend: null,
  });

  if (args.refs.length === 0) {
    return {
      value: args.mivau.value,
      summary: args.mivau.source,
      detail: { method: "mivau", components: [mivauComponent(1)] },
    };
  }

  const rows = args.refs.map((r) => {
    const date = new Date(r.date);
    const meta = REF_META[r.kind];
    const market = r.kind === "CATASTRO_VR" ? r.value / CATASTRO_VR_FACTOR : r.value;
    // Indexa desde cada fecha posible de los datos y se queda con el valor más
    // bajo (supuesto prudente). El peso, en cambio, decae desde la consulta.
    let best: { factor: number; note: string | null } | null = null;
    for (const d of dataDates(r.kind, date)) {
      const idx = args.indexFor(d);
      const f = idx?.factor ?? 1;
      if (!best || f < best.factor) best = { factor: f, note: idx?.note ?? null };
    }
    const factor = best!.factor;
    const ageMonths = Math.max(0, (now.getTime() - date.getTime()) / MONTH_MS);
    const weight = meta.weight * Math.pow(0.5, ageMonths / HALF_LIFE_MONTHS);
    return {
      weight,
      component: {
        label: r.label?.trim() || meta.label,
        kind: r.kind,
        date: r.date,
        original: r.value,
        indexed: market * factor,
        factor,
        share: 0,
        trend: best!.note,
        assumption: ASSUMPTION[r.kind]?.(date) ?? null,
      } satisfies AppraisalComponent,
    };
  });

  const totalWeight = rows.reduce((s, r) => s + r.weight, 0);
  const value = rows.reduce((s, r) => s + r.weight * r.component.indexed, 0) / totalWeight;
  const components = rows
    .map((r) => ({ ...r.component, share: r.weight / totalWeight }))
    .sort((a, b) => b.share - a.share);

  const n = rows.length;
  const trend = components.find((c) => c.trend)?.trend;
  const summary =
    `Media ponderada de ${n === 1 ? "1 referencia" : `${n} referencias`}` +
    (trend ? ` · actualizada con tendencia ${trend}` : "");

  return {
    value,
    summary,
    detail: { method: "media-ponderada", components: [...components, mivauComponent(0)] },
  };
}
