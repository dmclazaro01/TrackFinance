import "server-only";
import { prisma } from "@/lib/prisma";
import { localDateKey, type PortfolioSummary } from "@/lib/calc";

// Foto diaria del valor real del patrimonio (historial auténtico). Se guarda al
// abrir el panel, en el refresco "en vivo" y en el cron diario; una por usuario
// y día, que se va actualizando con el último valor bueno de ese día.

/** Como mucho una escritura cada 15 min por usuario desde el panel en vivo. */
const MIN_INTERVAL_MS = 15 * 60 * 1000;
const lastWrite = new Map<string, number>();

export type SnapshotPoint = {
  day: string;
  netWorth: number;
  investments: number;
  investmentCost: number;
  cash: number;
  realEstate: number;
  liabilities: number;
};

export async function recordSnapshot(
  userId: string,
  summary: PortfolioSummary,
  opts: { stale: boolean; force?: boolean },
): Promise<void> {
  const now = Date.now();
  if (!opts.force && !opts.stale && now - (lastWrite.get(userId) ?? 0) < MIN_INTERVAL_MS) {
    return;
  }
  const day = localDateKey(new Date());
  const data = {
    currency: summary.base,
    netWorth: summary.netWorth,
    investments: summary.investments,
    investmentCost: summary.investmentCost,
    cash: summary.cash,
    realEstate: summary.realEstate,
    liabilities: summary.liabilities,
  };
  await prisma.portfolioSnapshot.upsert({
    where: { userId_day: { userId, day } },
    create: { userId, day, ...data },
    // Sin cotización en vivo algunas posiciones se valoran a coste: esa foto
    // sólo se usa si el día aún no tiene ninguna; nunca pisa una buena.
    update: opts.stale ? {} : data,
  });
  if (!opts.stale) lastWrite.set(userId, now);
}

export async function getSnapshots(userId: string, days = 400): Promise<SnapshotPoint[]> {
  const from = new Date();
  from.setDate(from.getDate() - days);
  const rows = await prisma.portfolioSnapshot.findMany({
    where: { userId, day: { gte: localDateKey(from) } },
    orderBy: { day: "asc" },
    select: {
      day: true,
      netWorth: true,
      investments: true,
      investmentCost: true,
      cash: true,
      realEstate: true,
      liabilities: true,
    },
  });
  return rows;
}
