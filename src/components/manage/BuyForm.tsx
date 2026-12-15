"use client";

import { useMemo, useState } from "react";
import { buyHolding } from "@/app/actions";
import { SubmitButton, useFormAction, FormError } from "@/components/ui";
import { computeBuy, fmtCurrency, localDateKey } from "@/lib/calc";
import type { EnrichedHolding, CashInput } from "@/lib/calc";
import { Field } from "./shared";

function seedPrice(h: EnrichedHolding | null | undefined): string {
  if (h?.live && h.price != null) return String(h.price);
  return "";
}

const num = (v: string) => {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

/** Aportación puntual (sin DCA) a una inversión que ya está en el panel: se
 *  elige de un desplegable en vez de volver a escribir ISIN o nombre. */
export function BuyForm({
  holdings,
  accounts,
  onDone,
}: {
  holdings: EnrichedHolding[];
  accounts: CashInput[];
  onDone: () => void;
}) {
  const options = useMemo(
    () => [...holdings].sort((a, b) => a.name.localeCompare(b.name, "es")),
    [holdings],
  );
  const initial = options[0] ?? null;

  const [id, setId] = useState(initial?.id ?? "");
  const [mode, setMode] = useState<"eur" | "units">("eur");
  const [amount, setAmount] = useState("");
  const [price, setPrice] = useState(() => seedPrice(initial));

  const holding = useMemo(() => holdings.find((h) => h.id === id) ?? null, [holdings, id]);

  function onPick(next: string) {
    setId(next);
    setPrice(seedPrice(holdings.find((h) => h.id === next)));
  }

  const preview = useMemo(() => {
    if (!holding) return null;
    return computeBuy({
      mode,
      amount: num(amount),
      price: num(price),
      quantity: holding.baseQuantity,
      avgBuyPrice: holding.baseAvgBuyPrice,
    });
  }, [holding, mode, amount, price]);

  const { submit, error } = useFormAction(buyHolding, onDone, "Aportación registrada");
  const cur = holding?.currency ?? "EUR";
  const fc = (v: number) => fmtCurrency(v, cur);
  const today = localDateKey(new Date());
  const qty = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 4 });

  return (
    <form action={submit} className="grid grid-cols-2 gap-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="mode" value={mode} />

      <div className="col-span-2">
        <Field label="Inversión a la que aportas">
          <select
            className="input"
            required
            value={id}
            onChange={(e) => onPick(e.target.value)}
            aria-describedby="buy-holding-hint"
          >
            {options.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} ({h.isin ?? h.symbol})
              </option>
            ))}
          </select>
        </Field>
        {holding && (
          <p id="buy-holding-hint" className="text-xs text-muted mt-1">
            Ahora tienes {qty(holding.baseQuantity)} part. manuales a un precio medio de{" "}
            {fc(holding.baseAvgBuyPrice)}.
            {holding.dcaAmount > 0 && " El plan DCA sigue aparte, no cambia."}
          </p>
        )}
      </div>

      <div className="col-span-2 flex gap-2" role="group" aria-label="Cómo indicas la aportación">
        <button
          type="button"
          aria-pressed={mode === "eur"}
          className={`btn text-sm flex-1 ${mode === "eur" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setMode("eur")}
        >
          Importe ({cur === "EUR" ? "€" : cur})
        </button>
        <button
          type="button"
          aria-pressed={mode === "units"}
          className={`btn text-sm flex-1 ${mode === "units" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setMode("units")}
        >
          Participaciones
        </button>
      </div>

      <Field label={mode === "eur" ? "Importe aportado" : "Participaciones compradas"}>
        <input
          name="amount"
          type="text"
          inputMode="decimal"
          className="input"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={mode === "eur" ? "500" : "10"}
        />
      </Field>
      <Field label="Precio de compra (por participación)">
        <input
          name="price"
          type="text"
          inputMode="decimal"
          className="input"
          required
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </Field>

      <Field label="Fecha de la aportación">
        <input name="buyDate" type="date" className="input" required defaultValue={today} />
      </Field>
      <Field label="Cuenta de la que sale el dinero">
        <select name="accountId" className="input" defaultValue="">
          <option value="">No descontar de ninguna cuenta</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </Field>
      <p className="col-span-2 text-xs text-muted -mt-1">
        Si eliges cuenta, se anota un movimiento «Aportación {holding?.symbol ?? ""}» que resta de su
        saldo. Déjalo sin cuenta si el banco ya sincroniza ese cargo.
      </p>

      {preview?.ok && (
        <div
          className="col-span-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/40 p-3 text-sm space-y-1"
          role="status"
        >
          <div className="flex justify-between">
            <span className="text-muted">Compras</span>
            <span className="tabular-nums">
              {qty(preview.unitsIn)} part. · {fc(preview.cost)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Pasas a tener</span>
            <span className="tabular-nums">{qty(preview.quantity)} part.</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Nuevo precio medio</span>
            <span className="tabular-nums font-medium">{fc(preview.avgBuyPrice)}</span>
          </div>
        </div>
      )}
      {preview && !preview.ok && amount.trim() !== "" && (
        <p className="col-span-2 text-xs text-negative" role="status">
          {preview.error}
        </p>
      )}

      <FormError error={error} />
      <div className="col-span-2 mt-1">
        <SubmitButton>Registrar aportación</SubmitButton>
      </div>
    </form>
  );
}
