"use client";

import { useMemo, useState } from "react";
import { sellHolding } from "@/app/actions";
import { Modal, SubmitButton, useFormAction, FormError } from "@/components/ui";
import { computeSale, fmtCurrency, localDateKey } from "@/lib/calc";
import type { EnrichedHolding, CashInput } from "@/lib/calc";
import { Field, AccountSelect } from "./shared";

function seedPrice(h: EnrichedHolding | null | undefined): string {
  if (h?.live && h.price != null) return String(h.price);
  return "";
}

function SellForm({
  holdings,
  accounts,
  onDone,
}: {
  holdings: EnrichedHolding[];
  accounts: CashInput[];
  onDone: () => void;
}) {
  const sellable = holdings.filter((h) => h.baseQuantity > 0);
  const initial = sellable[0] ?? null;

  const [fromId, setFromId] = useState(initial?.id ?? "");
  const [mode, setMode] = useState<"eur" | "units">("units");
  const [amount, setAmount] = useState("");
  const [price, setPrice] = useState(() => seedPrice(initial));
  const [commission, setCommission] = useState("");

  const from = useMemo(
    () => holdings.find((h) => h.id === fromId) ?? null,
    [holdings, fromId],
  );

  function onFromChange(id: string) {
    setFromId(id);
    const h = holdings.find((x) => x.id === id);
    setPrice(seedPrice(h));
    setAmount("");
  }

  function sellAll() {
    if (!from) return;
    setMode("units");
    setAmount(String(from.baseQuantity));
  }

  const num = (v: string) => {
    const n = Number(v.replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  };

  // Previsualización en vivo con la misma matemática que usa el servidor.
  const preview = useMemo(() => {
    if (!from) return null;
    return computeSale({
      mode,
      amount: num(amount),
      price: num(price),
      quantity: from.baseQuantity,
      avgBuyPrice: from.baseAvgBuyPrice,
      commission: num(commission),
    });
  }, [from, mode, amount, price, commission]);

  const { submit, error } = useFormAction(sellHolding, onDone, "Venta registrada");
  const today = localDateKey(new Date());
  const cur = from?.currency ?? "EUR";
  const fc = (v: number) => fmtCurrency(v, cur);
  const fullExit =
    !!from && preview?.ok === true && preview.remainingQty <= 1e-9;

  return (
    <form action={submit} className="grid grid-cols-2 gap-3">
      {from && <input type="hidden" name="id" value={from.id} />}

      <div className="col-span-2">
        <Field label="Inversión a vender">
          <select
            name="fromSelect"
            className="input"
            required
            value={fromId}
            onChange={(e) => onFromChange(e.target.value)}
          >
            {sellable.length === 0 && (
              <option value="">— Sin participaciones manuales —</option>
            )}
            {sellable.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} ({h.symbol}) · {h.baseQuantity} part.
              </option>
            ))}
          </select>
        </Field>
        {from && (
          <p className="text-xs text-muted mt-1">
            Disponibles: {from.baseQuantity} part. · precio medio{" "}
            {fmtCurrency(from.baseAvgBuyPrice, cur)}.
            {from.dcaAmount > 0 && " El DCA no se vende y el plan sigue activo."}
          </p>
        )}
      </div>

      <div className="col-span-2 flex gap-2">
        <button
          type="button"
          aria-pressed={mode === "units"}
          className={`btn text-sm flex-1 ${mode === "units" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setMode("units")}
        >
          Participaciones
        </button>
        <button
          type="button"
          aria-pressed={mode === "eur"}
          className={`btn text-sm flex-1 ${mode === "eur" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setMode("eur")}
        >
          Importe (€)
        </button>
        <button type="button" className="btn btn-ghost text-sm" onClick={sellAll}>
          Vender todo
        </button>
        <input type="hidden" name="mode" value={mode} />
      </div>

      <Field label={mode === "units" ? "Participaciones a vender" : "Importe a vender"}>
        <input
          name="amount"
          type="text"
          inputMode="decimal"
          className="input"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={mode === "units" ? "10" : "2000"}
        />
      </Field>
      <Field label="Precio de venta (por participación)">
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

      <Field label="Fecha de venta">
        <input name="saleDate" type="date" className="input" required defaultValue={today} />
      </Field>
      <Field label="Comisión (opcional)">
        <input
          name="commission"
          type="text"
          inputMode="decimal"
          className="input"
          value={commission}
          onChange={(e) => setCommission(e.target.value)}
          placeholder="0"
        />
      </Field>

      <div className="col-span-2">
        <AccountSelect
          name="accountId"
          label="Cuenta donde entra el dinero"
          accounts={accounts}
          defaultValue={accounts[0]?.id}
        />
        <p className="text-xs text-muted mt-1">
          Se registra como movimiento «Venta {from?.symbol ?? ""}» en esa cuenta y
          suma a su saldo. La comisión se anota como gasto aparte.
        </p>
      </div>

      {preview?.ok && (
        <div className="col-span-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/40 p-3 text-sm space-y-1">
          <div className="flex justify-between">
            <span className="text-muted">Vendes</span>
            <span className="tabular-nums">{preview.unitsOut} part. · {fc(preview.gross)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Entra en efectivo (neto)</span>
            <span className="tabular-nums font-medium">{fc(preview.net)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Ganancia/pérdida realizada</span>
            <span
              className={`tabular-nums ${preview.realizedPL >= 0 ? "text-positive" : "text-negative"}`}
            >
              {fc(preview.realizedPL)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Quedan</span>
            <span className="tabular-nums">
              {fullExit
                ? from!.dcaAmount > 0
                  ? "0 part. manuales (el DCA sigue)"
                  : "0 — se elimina la posición"
                : `${preview.remainingQty} part.`}
            </span>
          </div>
        </div>
      )}
      {preview && !preview.ok && amount.trim() !== "" && (
        <p className="col-span-2 text-xs text-negative">{preview.error}</p>
      )}

      <FormError error={error} />
      <div className="col-span-2 mt-1">
        <SubmitButton>Confirmar venta</SubmitButton>
      </div>
    </form>
  );
}

export function SellHoldingButton({
  holdings,
  accounts,
}: {
  holdings: EnrichedHolding[];
  accounts: CashInput[];
}) {
  const [open, setOpen] = useState(false);
  const none = holdings.every((h) => h.baseQuantity <= 0);
  return (
    <>
      <button
        className="btn btn-ghost text-sm"
        onClick={() => setOpen(true)}
        disabled={none}
        title={none ? "No hay participaciones manuales para vender" : "Vender una posición"}
      >
        Vender
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Vender inversión">
        <SellForm holdings={holdings} accounts={accounts} onDone={() => setOpen(false)} />
      </Modal>
    </>
  );
}
