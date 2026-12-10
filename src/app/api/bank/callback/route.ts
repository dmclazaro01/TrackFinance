import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/enableBanking";
import { saveSessionAccounts } from "@/lib/bankSync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Vuelta del banco: valida `state`, canjea el `code` y guarda las cuentas autorizadas. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;
  const back = (q: string) => NextResponse.redirect(`${origin}/dashboard/bancos?${q}`);

  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.redirect(`${origin}/login`);

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (url.searchParams.get("error") || !code || !state) return back("error=cancelado");

  const pending = await prisma.bankAuthState.findUnique({ where: { state } });
  // `state` de un solo uso y ligado al usuario que lo inició.
  if (!pending || pending.userId !== userId) return back("error=estado");
  await prisma.bankAuthState.delete({ where: { state } }).catch(() => {});

  try {
    const s = await createSession(code);
    const validUntil = s.access?.valid_until ? new Date(s.access.valid_until) : null;
    const conn = await prisma.bankConnection.upsert({
      where: { sessionId: s.session_id },
      update: { validUntil },
      create: { userId, aspsp: pending.aspsp, sessionId: s.session_id, validUntil },
    });
    await saveSessionAccounts(conn.id, s.accounts ?? []);
    return back("ok=1");
  } catch (e) {
    console.warn("[bank] no se pudo crear la sesión:", e);
    return back("error=sesion");
  }
}
