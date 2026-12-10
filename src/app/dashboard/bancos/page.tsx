import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { bankConfigured } from "@/lib/enableBanking";
import { refreshEmptyConnections, syncUserBanksIfDue } from "@/lib/bankSync";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ChevronLeftIcon, RefreshIcon } from "@/components/icons";
import { disconnectBank, linkBankAccount, syncBanksNow } from "./actions";

export const dynamic = "force-dynamic";

// Nombres tal como los lista Enable Banking para España.
const BANKS = ["Banco Santander", "Banco de Sabadell", "Laboral Kutxa", "Revolut", "Trade Republic"];

const MESSAGES: Record<string, { ok: boolean; text: string }> = {
  ok: { ok: true, text: "Banco conectado. Enlaza cada cuenta con una cuenta de efectivo para importar sus movimientos." },
  config: { ok: false, text: "Enable Banking no está configurado en el servidor (faltan variables de entorno)." },
  banco: { ok: false, text: "Ese banco no está disponible." },
  inicio: { ok: false, text: "No se pudo iniciar la conexión con el banco. Inténtalo de nuevo." },
  cancelado: { ok: false, text: "La conexión se canceló o el banco devolvió un error." },
  estado: { ok: false, text: "La respuesta del banco no coincide con la solicitud. Vuelve a empezar." },
  sesion: { ok: false, text: "El banco aceptó, pero no se pudo completar la conexión. Inténtalo de nuevo." },
};

const dateFmt = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" });

export default async function BancosPage({ searchParams }: { searchParams: Promise<{ [k: string]: string | undefined }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const userId = session.user.id;
  const sp = await searchParams;
  const flash = sp.ok ? MESSAGES.ok : sp.error ? MESSAGES[sp.error] : undefined;

  after(() => syncUserBanksIfDue(userId).catch((e) => console.warn("[bank] sincronización automática:", e)));

  let loadError = false;
  let connections: Awaited<ReturnType<typeof loadConnections>> = [];
  let cash: { id: string; name: string }[] = [];
  try {
    await refreshEmptyConnections(userId);
    [connections, cash] = await Promise.all([
      loadConnections(userId),
      prisma.cashAccount.findMany({ where: { userId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);
  } catch (e) {
    console.warn("[bancos] no se pudieron leer las conexiones:", e);
    loadError = true;
  }

  return (
    <div className="flex-1">
      <header className="border-b border-[var(--border)] sticky top-0 z-30 bg-[var(--background)]/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <Link href="/dashboard" className="flex items-center gap-2 font-display font-bold">
            <Logo />
            <span className="hidden sm:inline">TrackFinance</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="btn btn-ghost text-sm">
              <ChevronLeftIcon /> Panel
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-display font-bold">Bancos</h1>
          <p className="text-sm text-muted mt-1">
            Conexión de solo lectura (Open Banking, a través de Enable Banking). La app puede ver saldos y movimientos, nunca mover dinero.
            El consentimiento caduca y hay que renovarlo.
          </p>
        </div>

        {flash && (
          <div className={`card p-4 text-sm ${flash.ok ? "" : "text-negative"}`} role="status">
            {flash.text}
          </div>
        )}

        {loadError && (
          <div className="card p-4 text-sm text-negative" role="alert">
            No se pudo leer la información bancaria. Si acabas de actualizar la app, falta aplicar el cambio de esquema de la base de datos
            (<code>npx prisma db push</code>).
          </div>
        )}

        {!bankConfigured() && (
          <div className="card p-4 text-sm text-negative" role="alert">
            Faltan <code>ENABLE_BANKING_APP_ID</code> y <code>ENABLE_BANKING_PRIVATE_KEY</code> en las variables de entorno.
          </div>
        )}

        <section className="card p-6 space-y-3">
          <h2 className="font-semibold">Conectar un banco</h2>
          <p className="text-xs text-muted">
            Te llevará a la web o app de tu banco para que autorices el acceso de lectura. Al volver, enlaza cada cuenta con una cuenta de
            efectivo de TrackFinance.
          </p>
          <div className="flex flex-wrap gap-2">
            {BANKS.map((b) => (
              <a key={b} href={`/api/bank/connect?aspsp=${encodeURIComponent(b)}`} className="btn btn-ghost text-sm">
                {b}
              </a>
            ))}
          </div>
        </section>

        {connections.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold">Conexiones</h2>
              <form action={syncBanksNow}>
                <button className="btn btn-primary text-sm" type="submit">
                  <RefreshIcon size={16} /> Sincronizar ahora
                </button>
              </form>
            </div>

            {connections.map((c) => {
              const days = daysLeft(c.validUntil);
              const expired = days != null && days <= 0;
              return (
                <div key={c.id} className="card p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <h3 className="font-semibold">{c.aspsp}</h3>
                      <p className={`text-xs mt-0.5 ${expired || (days != null && days <= 7) ? "text-negative" : "text-muted"}`}>
                        {c.validUntil
                          ? expired
                            ? `Consentimiento caducado el ${dateFmt.format(c.validUntil)}. Vuelve a conectar el banco.`
                            : `Consentimiento válido hasta el ${dateFmt.format(c.validUntil)} (${days} ${days === 1 ? "día" : "días"}).`
                          : "Sin fecha de caducidad conocida."}
                      </p>
                    </div>
                    <form action={disconnectBank}>
                      <input type="hidden" name="connectionId" value={c.id} />
                      <button className="btn btn-ghost text-sm" type="submit" title="Se conservan los movimientos ya importados">
                        Desconectar
                      </button>
                    </form>
                  </div>

                  {c.accounts.length === 0 && (
                    <p className="text-sm text-muted border-t border-[var(--border)] pt-3">
                      El banco autorizó la conexión pero no ha compartido ninguna cuenta. Prueba a desconectar y volver a conectar, marcando
                      las cuentas que quieras compartir. Si sigue igual, ese banco no expone sus cuentas por Open Banking.
                    </p>
                  )}
                  <ul className="space-y-3">
                    {c.accounts.map((a) => (
                      <li key={a.id} className="border-t border-[var(--border)] pt-3">
                        <div className="flex items-center justify-between gap-3 flex-wrap">
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate">{a.label ?? "Cuenta"}</div>
                            <div className="text-xs text-muted">
                              {a.iban ? `${a.iban.slice(0, 4)} •••• ${a.iban.slice(-4)} · ` : ""}
                              {a.currency}
                              {a.lastSyncAt ? ` · sincronizada ${dateFmt.format(a.lastSyncAt)}` : " · sin sincronizar"}
                            </div>
                            {a.lastError && <div className="text-xs text-negative mt-1">Último error: {a.lastError}</div>}
                          </div>
                          <form action={linkBankAccount} className="flex items-center gap-2">
                            <input type="hidden" name="bankAccountId" value={a.id} />
                            <select name="cashAccountId" defaultValue={a.cashAccountId ?? ""} className="input text-sm" aria-label="Cuenta de efectivo">
                              <option value="">Sin enlazar (no importa)</option>
                              {cash.map((x) => (
                                <option key={x.id} value={x.id}>
                                  {x.name}
                                </option>
                              ))}
                            </select>
                            <button className="btn btn-ghost text-sm" type="submit">
                              Guardar
                            </button>
                          </form>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}

            <p className="text-xs text-muted">
              Al abrir el panel se sincroniza sola cada cuenta cuya última consulta tenga más de 6 horas: los bancos limitan las consultas sin usuario presente (a menudo 4 al día). El botón manual no espera, pero si el banco alcanza su límite lo indicará aquí. La primera sincronización solo fija el saldo y el punto de partida: no importa historial, así no se duplica lo que ya tenías apuntado. A partir de ahí entran solo los movimientos nuevos, y el saldo de la cuenta de efectivo enlazada pasa a ser el del banco. No se importan la nómina ni los traspasos entre tus cuentas de final y principio de mes (del 25 al 5): los gestiona la app sola con el reparto de la nómina. Si apuntas a mano un movimiento que luego llega del banco, podría salir duplicado: revísalo en Movimientos.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}

/** Días que quedan de consentimiento (negativo o 0 = caducado). */
function daysLeft(until: Date | null): number | null {
  return until ? Math.ceil((until.getTime() - Date.now()) / 86_400_000) : null;
}

function loadConnections(userId: string) {
  return prisma.bankConnection.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: { accounts: { orderBy: { label: "asc" } } },
  });
}
