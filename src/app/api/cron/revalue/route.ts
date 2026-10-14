import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { computeAppraisal } from "@/lib/valuation";
import { loadPortfolio } from "@/lib/portfolio";
import { recordSnapshot } from "@/lib/snapshots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily re-valuation of every property with online appraisal enabled.
 * Triggered by Vercel Cron (see vercel.json). Protected by CRON_SECRET:
 * Vercel attaches `Authorization: Bearer <CRON_SECRET>` to cron requests.
 */
export async function GET(req: Request) {
  // Fail-closed: sin CRON_SECRET configurado el endpoint queda DENEGADO —
  // nunca público por un despiste de configuración.
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET no configurado" }, { status: 500 });
  }
  const auth = req.headers.get("authorization");
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const properties = await prisma.property.findMany({
    where: { autoValuation: true, cadastralRef: { not: null } },
    select: { id: true, cadastralRef: true, references: true },
  });

  let updated = 0;
  const sources: { id: string; value: number; source: string }[] = [];
  for (const p of properties) {
    if (!p.cadastralRef) continue;
    const appraisal = await computeAppraisal(
      p.cadastralRef,
      p.references.map((r) => ({
        kind: r.kind,
        label: r.label,
        value: r.value,
        date: r.date.toISOString(),
      })),
    );
    if (!appraisal) continue;
    sources.push({ id: p.id, value: appraisal.value, source: appraisal.source });
    await prisma.property.update({
      where: { id: p.id },
      data: {
        surfaceM2: appraisal.surfaceM2,
        province: appraisal.province,
        appraisedValue: appraisal.value,
        appraisedAt: new Date(),
        appraisalSource: appraisal.source,
        appraisalDetail: appraisal.detail,
      },
    });
    // Histórico: sólo un punto nuevo si el valor ha cambiado — la tabla no
    // debe crecer con duplicados diarios.
    const last = await prisma.propertyValuation.findFirst({
      where: { propertyId: p.id },
      orderBy: { date: "desc" },
      select: { value: true },
    });
    if (last?.value !== appraisal.value) {
      await prisma.propertyValuation.create({
        data: { propertyId: p.id, value: appraisal.value },
      });
    }
    updated += 1;
  }

  // Foto diaria del patrimonio de cada usuario, aunque ese día no abra el panel.
  let snapshots = 0;
  const users = await prisma.user.findMany({ select: { id: true } });
  for (const u of users) {
    try {
      const pf = await loadPortfolio(u.id);
      await recordSnapshot(u.id, pf.summary, { stale: pf.stalePrices.length > 0, force: true });
      snapshots += 1;
    } catch (e) {
      console.warn(`[cron] foto del patrimonio fallida para ${u.id}:`, e);
    }
  }

  return NextResponse.json({ ok: true, scanned: properties.length, updated, sources, snapshots });
}
