"use client";

import { useState } from "react";
import { addPropertyReference } from "@/app/actions";
import { Modal, SubmitButton, useFormAction, FormError } from "@/components/ui";
import { DeleteButton } from "@/components/dashboard/widgets";
import { fmtCurrency, localDateKey, type PropertyInput } from "@/lib/calc";
import { REF_KINDS, REF_META, type RefKind } from "@/lib/valuationBlend";
import { Field } from "./shared";

/** Dónde conseguir cada tipo de referencia (enlaces oficiales). */
const REF_LINK: Partial<Record<RefKind, { href: string; text: string }>> = {
  CATASTRO_VR: {
    // Consulta directa del valor de referencia del ejercicio en curso.
    href: `https://www.sedecatastro.gob.es/Accesos/SECAccvrTC.aspx?destino=3&ejercicio=${new Date().getFullYear()}`,
    text: "Consultar mi valor de referencia",
  },
  NOTARIADO: {
    href: "https://www.penotariado.com/inmobiliario/",
    text: "Abrir el Portal Estadístico del Notariado",
  },
};

function ReferenceForm({ property }: { property: PropertyInput }) {
  const [kind, setKind] = useState<RefKind>("TASACION");
  const [mode, setMode] = useState<"total" | "m2">("total");
  // Tras guardar, React 19 resetea los campos no controlados del formulario.
  const { submit, error } = useFormAction(addPropertyReference, () => {
    setKind("TASACION");
    setMode("total");
  });
  const meta = REF_META[kind];
  const link = REF_LINK[kind];
  const canPerM2 = !!property.surfaceM2;
  const today = localDateKey(new Date());

  return (
    <form action={submit} className="grid grid-cols-2 gap-3">
      <input type="hidden" name="propertyId" value={property.id} />
      <input type="hidden" name="mode" value={mode} />

      <div className="col-span-2">
        <Field label="Tipo de referencia">
          <select
            name="kind"
            className="input"
            value={kind}
            onChange={(e) => {
              const k = e.target.value as RefKind;
              setKind(k);
              // El Notariado se consulta en €/m²; el resto suele ser un importe total.
              setMode(k === "NOTARIADO" && canPerM2 ? "m2" : "total");
            }}
          >
            {REF_KINDS.map((k) => (
              <option key={k} value={k}>
                {REF_META[k].label} · peso {REF_META[k].weight}
              </option>
            ))}
          </select>
        </Field>
        <p className="text-xs text-muted mt-1">
          {meta.hint}
          {link && (
            <>
              {" "}
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] underline underline-offset-2"
              >
                {link.text}
              </a>
            </>
          )}
        </p>
      </div>

      <div className="col-span-2">
        <Field label="Etiqueta (opcional)">
          <input
            name="label"
            className="input"
            maxLength={80}
            placeholder={kind === "ONLINE" ? "Idealista, Unicaja, Fotocasa…" : "Ej. Tasación hipotecaria"}
          />
        </Field>
      </div>

      <div className="col-span-2 flex gap-2">
        <button
          type="button"
          className={`btn text-sm flex-1 ${mode === "total" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setMode("total")}
        >
          Importe total (€)
        </button>
        <button
          type="button"
          className={`btn text-sm flex-1 ${mode === "m2" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setMode("m2")}
          disabled={!canPerM2}
          title={canPerM2 ? undefined : "Se necesitan los m² del Catastro"}
        >
          €/m²{canPerM2 ? ` × ${property.surfaceM2} m²` : ""}
        </button>
      </div>

      <Field label={mode === "m2" ? "Precio por m²" : "Valor"}>
        <input
          name="amount"
          type="text"
          inputMode="decimal"
          className="input"
          required
          placeholder={mode === "m2" ? "1400" : "131000"}
        />
      </Field>
      <Field label="Fecha de la valoración">
        <input name="date" type="date" className="input" required defaultValue={today} max={today} />
      </Field>

      <FormError error={error} />
      <div className="col-span-2 mt-1">
        <SubmitButton>Añadir referencia</SubmitButton>
      </div>
    </form>
  );
}

export function PropertyReferencesButton({
  property,
  base,
}: {
  property: PropertyInput;
  base: string;
}) {
  const [open, setOpen] = useState(false);
  const n = property.references.length;
  const c = (v: number) => fmtCurrency(v, base);

  return (
    <>
      <button
        type="button"
        className="text-xs text-[var(--accent)] hover:underline underline-offset-2"
        onClick={() => setOpen(true)}
      >
        {n === 0 ? "Añadir referencias" : `Referencias (${n})`}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Referencias · ${property.name}`}>
        <p className="text-sm text-muted mb-4">
          Añade valoraciones de tu vivienda: una tasación, el valor de referencia del Catastro,
          el €/m² del Notariado o valoradores online. Cada una se actualiza con la tendencia del
          mercado (MIVAU) desde su fecha, y el valor final es su media ponderada por fiabilidad
          y antigüedad. La media del MIVAU de tu municipio sólo se usa si no hay ninguna.
        </p>

        {n > 0 && (
          <ul className="mb-5 divide-y divide-[var(--border)] border border-[var(--border)] rounded-xl">
            {property.references.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <div className="min-w-0">
                  <div className="font-medium truncate">{r.label || REF_META[r.kind].label}</div>
                  <div className="text-xs text-muted">
                    {REF_META[r.kind].label} ·{" "}
                    {new Date(r.date).toLocaleDateString("es-ES", { month: "short", year: "numeric" })}
                    {r.pricePerM2 != null && ` · ${c(r.pricePerM2)}/m²`}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="tabular-nums">{c(r.value)}</span>
                  <DeleteButton id={r.id} kind="propertyReference" name={r.label || "referencia de valoración"} />
                </div>
              </li>
            ))}
          </ul>
        )}

        <ReferenceForm property={property} />
      </Modal>
    </>
  );
}
