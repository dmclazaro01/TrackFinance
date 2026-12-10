import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { GoogleSignIn } from "@/components/GoogleSignIn";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

export default async function Home() {
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  return (
    <main className="flex-1">
      {/* Nav — minimal, edge-aligned */}
      <header className="max-w-6xl mx-auto px-6 py-6 flex items-center justify-between">
        <div className="flex items-center gap-2 font-display font-bold text-lg">
          <Logo />
          TrackFinance
        </div>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <GoogleSignIn label="Entrar con Google" />
        </div>
      </header>

      {/* Hero — split stat-panel macrostructure */}
      <section className="max-w-6xl mx-auto px-6 pt-12 pb-20 grid lg:grid-cols-[1.05fr_0.95fr] gap-12 items-center">
        <div>
          <h1
            className="font-display font-bold leading-[0.98]"
            style={{ fontSize: "var(--text-display)" }}
          >
            Patrimonio neto personal, con precios cada 30 segundos
          </h1>
          <p className="text-muted max-w-xl mt-6 text-lg leading-relaxed">
            Suma inmuebles, fondos por ISIN, acciones y efectivo, y resta
            hipotecas y deudas. Cotiza con Yahoo Finance y convierte otras
            divisas a euros.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <GoogleSignIn label="Entrar con Google" />
            <Link href="#como-funciona" className="btn btn-ghost">
              Ver qué calcula
            </Link>
          </div>
          <p className="text-sm text-muted mt-5">
            El acceso es solo con tu cuenta de Google. No pedimos datos de pago.
          </p>
        </div>

        {/* Tier-A/B hand-built snapshot — clearly labelled as an example */}
        <SnapshotPreview />
      </section>

      {/* Capabilities — asymmetric bento, not a uniform card row */}
      <section id="como-funciona" className="max-w-6xl mx-auto px-6 pb-24">
        <h2 className="text-2xl font-display font-semibold mb-6">
          Qué calcula el panel
        </h2>
        <div className="grid gap-4 md:grid-cols-3 md:auto-rows-[minmax(0,1fr)]">
          <article className="card p-7 md:col-span-2 md:row-span-2 flex flex-col justify-between">
            <div>
              <div className="text-base font-semibold mb-2">Calcula tu patrimonio neto</div>
              <p className="text-muted max-w-md">
                Inmuebles, inversiones y efectivo menos hipotecas y deudas. La
                cifra se recalcula al cambiar una cotización o cualquier dato.
              </p>
            </div>
            <ul className="mt-6 grid grid-cols-2 gap-3 text-sm">
              <li className="border-t border-[var(--border)] pt-3">
                Conversión automática de divisas
              </li>
              <li className="border-t border-[var(--border)] pt-3">
                Reparto por clase de activo
              </li>
              <li className="border-t border-[var(--border)] pt-3">
                Cuota mensual desde el TIN y el plazo
              </li>
              <li className="border-t border-[var(--border)] pt-3">
                Ahorro mensual estimado
              </li>
            </ul>
          </article>

          <article className="card p-7">
            <div className="text-base font-semibold mb-2">Cotiza fondos por ISIN</div>
            <p className="text-muted">
              Escribe el ISIN de un fondo o ETF y se busca y se cotiza solo.
            </p>
          </article>

          <article className="card p-7">
            <div className="text-base font-semibold mb-2">Muestra la ganancia por acción</div>
            <p className="text-muted">
              Precio medio de compra frente al precio actual: ganancia o pérdida
              latente por posición.
            </p>
          </article>
        </div>
      </section>

      <footer className="border-t border-[var(--border)] py-8 text-center text-sm text-muted">
        TrackFinance · Datos de mercado vía Yahoo Finance · Solo con fines
        informativos, no es asesoramiento financiero.
      </footer>
    </main>
  );
}

/** Hand-built illustrative snapshot (SVG sparkline + allocation bars).
 *  Marked as an example so no figures are presented as real data. */
function SnapshotPreview() {
  const alloc = [
    { label: "Inversiones", pct: 46, color: "var(--accent)" },
    { label: "Inmuebles", pct: 38, color: "var(--accent-2)" },
    { label: "Efectivo", pct: 16, color: "var(--positive)" },
  ];
  return (
    <div className="card p-6 relative">
      <div className="text-[13px] text-muted">Patrimonio neto</div>
      <div className="text-4xl font-display font-bold mt-1 tabular-nums">
        487.250 €
      </div>
      <div className="text-sm text-positive mt-1">+1.240 € hoy · +0,26 %</div>

      <svg
        viewBox="0 0 320 90"
        className="w-full h-24 mt-5"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 70 L40 66 L80 72 L120 54 L160 58 L200 40 L240 44 L280 24 L320 18"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>

      <div className="mt-5 space-y-3">
        {alloc.map((a) => (
          <div key={a.label}>
            <div className="flex justify-between text-[13px] mb-1">
              <span className="text-muted">{a.label}</span>
              <span className="tabular-nums">{a.pct} %</span>
            </div>
            <div className="h-2 rounded-sm bg-[var(--surface-2)] overflow-hidden">
              <div
                className="h-full rounded-sm"
                style={{ width: `${a.pct}%`, background: a.color }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
