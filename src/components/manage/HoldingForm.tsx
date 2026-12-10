"use client";

import { useState } from "react";
import { addHolding, updateHolding } from "@/app/actions";
import { Modal, SubmitButton, useFormAction, FormError } from "@/components/ui";
import { activeDcaPause, localDateKey } from "@/lib/calc";
import type { EnrichedHolding, CashInput } from "@/lib/calc";
import { Field, EditIcon } from "./shared";
import { BuyForm } from "./BuyForm";

type SearchResult = {
  symbol: string;
  name: string;
  exchange: string | null;
  type: string | null;
  isin: string | null;
};

function SymbolSearch({ onPick }: { onPick: (r: SearchResult) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  async function run() {
    if (!q.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      const json = await res.json();
      setResults(json.results ?? []);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mb-4">
      <span className="label">Buscar por nombre, ticker o ISIN</span>
      <div className="flex gap-2">
        <input
          className="input"
          placeholder="Ej. AAPL, Vanguard, IE00B4L5Y983"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              run();
            }
          }}
        />
        <button type="button" className="btn btn-ghost" onClick={run}>
          {loading ? "…" : "Buscar"}
        </button>
      </div>
      {results.length > 0 && (
        <ul className="mt-2 max-h-48 overflow-y-auto border border-[var(--border)] rounded-lg divide-y divide-[var(--border)]">
          {results.map((r) => (
            <li key={r.symbol}>
              <button
                type="button"
                className="w-full text-left px-3 py-2 hover:bg-[var(--surface-2)] text-sm"
                onClick={() => {
                  onPick(r);
                  setResults([]);
                }}
              >
                <span className="font-semibold">{r.symbol}</span>{" "}
                <span className="text-muted">— {r.name}</span>
                {r.exchange && (
                  <span className="text-muted text-xs"> · {r.exchange}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const monthName = (d: Date) => d.toLocaleDateString("es-ES", { month: "long" });
const monthYear = (iso: string) =>
  new Date(iso).toLocaleDateString("es-ES", { month: "long", year: "numeric" });

/** Casilla para pausar temporalmente el DCA (y reanudarlo al desmarcar). */
function DcaPauseControl({ holding }: { holding: EnrichedHolding }) {
  const active = activeDcaPause(holding.dcaPauses);
  const [checked, setChecked] = useState(!!active);
  const now = new Date();
  const thisMonth = monthName(now);
  const nextMonth = monthName(new Date(now.getFullYear(), now.getMonth() + 1, 1));
  const scheduled = active && new Date(active.from) > now;

  return (
    <div className="col-span-2 mt-1 border-t border-[var(--border)] pt-3">
      <label className="flex items-center gap-2 text-sm">
        <input
          name="dcaPaused"
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          className="w-4 h-4 accent-[var(--accent)]"
        />
        Pausar aportaciones temporalmente
      </label>

      {checked && !active && (
        <div className="mt-2">
          <Field label="Pausar desde">
            <select name="dcaPauseFrom" className="input" defaultValue="this">
              <option value="this">Este mes (no cuenta la aportación de {thisMonth})</option>
              <option value="next">Desde {nextMonth} (aún cuenta la de {thisMonth})</option>
            </select>
          </Field>
          <p className="text-xs text-muted mt-1">
            Lo ya aportado no cambia. Desmarca la casilla cuando quieras reanudarlo.
          </p>
        </div>
      )}
      {checked && active && (
        <p className="text-xs text-muted mt-1.5">
          {scheduled ? "Se pausará desde " : "En pausa desde "}
          {monthYear(active.from)}. Desmarca y guarda para reanudarlo.
        </p>
      )}
      {!checked && active && (
        <p className="text-xs text-muted mt-1.5">
          Al guardar se reanuda: la próxima aportación del plan vuelve a contar.
        </p>
      )}
    </div>
  );
}

function HoldingForm({
  initial,
  onDone,
}: {
  initial?: EnrichedHolding;
  onDone: () => void;
}) {
  const isEdit = !!initial;
  // For edit, keep a key seed so search-picks can override the field defaults.
  const [picked, setPicked] = useState<SearchResult | null>(null);
  const seed = picked?.symbol ?? initial?.symbol ?? "new";
  const { submit, error } = useFormAction(
    (fd) => (isEdit ? updateHolding(fd) : addHolding(fd)),
    () => {
      setPicked(null);
      onDone();
    },
  );

  return (
    <>
      {!isEdit && <SymbolSearch onPick={setPicked} />}
      <form action={submit} className="grid grid-cols-2 gap-3">
        {isEdit && <input type="hidden" name="id" value={initial!.id} />}
        <div className="col-span-2">
          <Field label="Nombre">
            <input
              name="name"
              className="input"
              required
              defaultValue={picked?.name ?? initial?.name ?? ""}
              key={`name-${seed}`}
            />
          </Field>
        </div>
        <Field label="Símbolo (Yahoo)">
          <input
            name="symbol"
            className="input"
            required
            defaultValue={picked?.symbol ?? initial?.symbol ?? ""}
            key={`sym-${seed}`}
          />
        </Field>
        <Field label="ISIN (opcional)">
          <input
            name="isin"
            className="input"
            defaultValue={picked?.isin ?? initial?.isin ?? ""}
            key={`isin-${seed}`}
          />
        </Field>
        <Field label="Tipo">
          <select name="type" className="input" defaultValue={initial?.type ?? "STOCK"}>
            <option value="STOCK">Acción</option>
            <option value="ETF">ETF</option>
            <option value="FUND">Fondo</option>
            <option value="CRYPTO">Cripto</option>
            <option value="BOND">Bono</option>
            <option value="OTHER">Otro</option>
          </select>
        </Field>
        <Field label="Divisa">
          <input
            name="currency"
            className="input"
            maxLength={3}
            defaultValue={initial?.currency ?? "EUR"}
          />
        </Field>
        <Field label="Cantidad / participaciones">
          <input
            name="quantity"
            type="text"
            inputMode="decimal"
            className="input"
            required
            defaultValue={initial ? initial.baseQuantity : ""}
          />
        </Field>
        <Field label="Precio medio de compra">
          <input
            name="avgBuyPrice"
            type="text"
            inputMode="decimal"
            className="input"
            required
            defaultValue={initial ? initial.baseAvgBuyPrice : ""}
          />
        </Field>

        {/* DCA */}
        <div className="col-span-2 mt-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3">
          <div className="text-sm font-semibold mb-1">Aportación mensual (DCA)</div>
          <p className="text-xs text-muted mb-3">
            Opcional. Cada mes desde la fecha indicada se compran participaciones al
            precio de ese mes y la posición se actualiza sola.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Importe mensual (€)">
              <input
                name="dcaAmount"
                type="text"
                inputMode="decimal"
                className="input"
                placeholder="0"
                defaultValue={initial?.dcaAmount ? initial.dcaAmount : ""}
              />
            </Field>
            <Field label="Fecha de inicio">
              <input
                name="dcaStartDate"
                type="date"
                className="input"
                defaultValue={initial?.dcaStartDate ? localDateKey(initial.dcaStartDate) : ""}
              />
            </Field>
            {isEdit && initial!.dcaAmount > 0 && <DcaPauseControl holding={initial!} />}
          </div>
        </div>

        <FormError error={error} />
        <div className="col-span-2 mt-2">
          <SubmitButton>{isEdit ? "Guardar cambios" : "Añadir inversión"}</SubmitButton>
        </div>
      </form>
    </>
  );
}

/** Alta de inversión. Si ya hay posiciones, el modal ofrece dos pestañas:
 *  una inversión nueva o una aportación puntual a una existente (desplegable). */
export function AddHoldingButton({
  holdings = [],
  accounts = [],
}: {
  holdings?: EnrichedHolding[];
  accounts?: CashInput[];
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"new" | "existing">("new");
  const canTopUp = holdings.length > 0;
  const close = () => {
    setOpen(false);
    setTab("new");
  };
  return (
    <>
      <button className="btn btn-primary text-sm" onClick={() => setOpen(true)}>
        + Añadir inversión
      </button>
      <Modal open={open} onClose={close} title="Añadir inversión">
        {canTopUp && (
          <div className="flex gap-2 mb-4" role="group" aria-label="Qué quieres añadir">
            <button
              type="button"
              aria-pressed={tab === "new"}
              className={`btn text-sm flex-1 ${tab === "new" ? "btn-primary" : "btn-ghost"}`}
              onClick={() => setTab("new")}
            >
              Inversión nueva
            </button>
            <button
              type="button"
              aria-pressed={tab === "existing"}
              className={`btn text-sm flex-1 ${tab === "existing" ? "btn-primary" : "btn-ghost"}`}
              onClick={() => setTab("existing")}
            >
              Aportación a una que ya tengo
            </button>
          </div>
        )}
        {canTopUp && tab === "existing" ? (
          <BuyForm holdings={holdings} accounts={accounts} onDone={close} />
        ) : (
          <HoldingForm onDone={close} />
        )}
      </Modal>
    </>
  );
}

export function EditHoldingButton({ holding }: { holding: EnrichedHolding }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="text-muted hover:text-[var(--accent)] text-sm px-1"
        onClick={() => setOpen(true)}
        aria-label={`Editar ${holding.name}`}
      >
        <EditIcon />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Editar · ${holding.name}`}>
        <HoldingForm initial={holding} onDone={() => setOpen(false)} />
      </Modal>
    </>
  );
}
