import { NextResponse, after } from "next/server";
import { auth } from "@/auth";
import { loadPortfolio } from "@/lib/portfolio";
import { recordSnapshot } from "@/lib/snapshots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;
  const snapshot = await loadPortfolio(userId);
  after(() =>
    recordSnapshot(userId, snapshot.summary, { stale: snapshot.stalePrices.length > 0 }).catch(
      (e) => console.warn("[snapshots] no se pudo guardar:", e),
    ),
  );
  return NextResponse.json(snapshot, {
    headers: { "Cache-Control": "no-store" },
  });
}
