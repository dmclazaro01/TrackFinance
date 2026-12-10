import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { bankConfigured, listAspsps, startAuth } from "@/lib/enableBanking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CONSENT_SECONDS = 180 * 86_400;
const DEFAULT_CONSENT_SECONDS = 90 * 86_400;

/** Inicia la conexión de solo lectura con un banco y redirige a su pantalla de consentimiento. */
export async function GET(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  const origin = new URL(req.url).origin;
  if (!userId) return NextResponse.redirect(`${origin}/login`);
  if (!bankConfigured()) return NextResponse.redirect(`${origin}/dashboard/bancos?error=config`);

  const aspsp = new URL(req.url).searchParams.get("aspsp")?.trim();
  if (!aspsp) return NextResponse.redirect(`${origin}/dashboard/bancos?error=banco`);

  try {
    // Solo bancos que Enable Banking lista para España, y con la validez máxima que admiten.
    const bank = (await listAspsps("ES")).find((a) => a.name === aspsp);
    if (!bank) return NextResponse.redirect(`${origin}/dashboard/bancos?error=banco`);
    const validFor = Math.min(bank.maximum_consent_validity ?? DEFAULT_CONSENT_SECONDS, MAX_CONSENT_SECONDS);

    const state = crypto.randomUUID();
    await prisma.bankAuthState.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 3_600_000) } } });
    await prisma.bankAuthState.create({ data: { state, userId, aspsp } });

    const redirectUrl = process.env.BANK_REDIRECT_URL || `${origin}/api/bank/callback`;
    const { url } = await startAuth({ aspsp, state, redirectUrl, validForSeconds: validFor });
    return NextResponse.redirect(url);
  } catch (e) {
    console.warn("[bank] no se pudo iniciar la autorización:", e);
    return NextResponse.redirect(`${origin}/dashboard/bancos?error=inicio`);
  }
}
