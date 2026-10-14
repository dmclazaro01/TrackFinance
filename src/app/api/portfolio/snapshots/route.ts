import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getSnapshots } from "@/lib/snapshots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Historial real: fotos diarias guardadas del patrimonio del usuario. */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const series = await getSnapshots(session.user.id);
  return NextResponse.json({ series }, { headers: { "Cache-Control": "no-store" } });
}
