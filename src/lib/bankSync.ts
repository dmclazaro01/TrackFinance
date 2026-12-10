import "server-only";
import { prisma } from "@/lib/prisma";
import { BankApiError, fetchBalances, fetchTransactions, getSession } from "@/lib/enableBanking";
import { ignoreReason, keywordsFrom, mapBankTransaction, pickBalance } from "@/lib/bankMap";

const DAY = 86_400_000;
/** Siguientes sincronizaciones: solapan 2 días por si un banco contabiliza con retraso. */
const OVERLAP_DAYS = 2;
/**
 * Sin un usuario presente, muchos bancos admiten solo ~4 consultas de datos al día
 * por cuenta (Enable Banking recomienda esperar ~6 h). Las sincronizaciones
 * automáticas respetan ese intervalo; el botón manual no lo aplica, pero si el
 * banco contesta 429 se avisa y se frena.
 */
export const AUTO_MIN_INTERVAL_MS = 6 * 3_600_000;
/** Tras un 429 no se reintenta esa cuenta en este rato. */
const RATE_LIMIT_COOLDOWN_MS = AUTO_MIN_INTERVAL_MS;

// En memoria del proceso: evita sincronizaciones simultáneas y reintentos tras un 429.
const inFlight = new Map<string, Promise<SyncResult>>();
const coolingDown = new Map<string, number>();

export type SyncResult = {
  accounts: number;
  imported: number;
  skipped: number;
  ignored: number;
  baselined: number;
  errors: string[];
};

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const startOfDay = (d: Date) => new Date(`${ymd(d)}T00:00:00Z`);

/** Guarda las cuentas autorizadas de una sesión (idempotente). */
export async function saveSessionAccounts(
  connectionId: string,
  accounts: { uid: string; name?: string | null; currency?: string | null; account_id?: { iban?: string | null } | null }[],
) {
  for (const a of accounts) {
    await prisma.bankAccount.upsert({
      where: { connectionId_uid: { connectionId, uid: a.uid } },
      update: {},
      create: {
        connectionId,
        uid: a.uid,
        label: a.name ?? null,
        iban: a.account_id?.iban ?? null,
        currency: a.currency ?? "EUR",
      },
    });
  }
}

/**
 * Conexiones que se autorizaron pero se quedaron sin cuentas guardadas (p. ej. si
 * falló el retorno): las recupera de la sesión del banco, que sigue vigente.
 */
export async function refreshEmptyConnections(userId: string): Promise<void> {
  const empty = await prisma.bankConnection.findMany({
    where: { userId, accounts: { none: {} }, OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }] },
  });
  for (const c of empty) {
    try {
      const s = await getSession(c.sessionId);
      await saveSessionAccounts(c.id, s.accounts ?? []);
    } catch (e) {
      console.warn(`[bank] no se pudieron recuperar las cuentas de ${c.aspsp}:`, e);
    }
  }
}

/**
 * Sincroniza (solo lectura) las cuentas bancarias enlazadas a una cuenta de efectivo.
 *
 * La PRIMERA vez que se sincroniza una cuenta no se importa ningún movimiento:
 * se fija el saldo y se anota el momento (`syncedFrom`) y los movimientos que ya
 * existían ese día (`baselineIds`). A partir de ahí solo entra lo nuevo, de modo
 * que lo que ya tenías apuntado a mano no se duplica.
 */
export function syncUserBanks(userId: string, opts: { auto?: boolean } = {}): Promise<SyncResult> {
  const running = inFlight.get(userId);
  if (running) return running;
  const p = runSync(userId, opts).finally(() => inFlight.delete(userId));
  inFlight.set(userId, p);
  return p;
}

/** Sincronización automática: solo las cuentas cuya última consulta supera el intervalo permitido. */
export const syncUserBanksIfDue = (userId: string) => syncUserBanks(userId, { auto: true });

async function runSync(userId: string, opts: { auto?: boolean }): Promise<SyncResult> {
  const result: SyncResult = { accounts: 0, imported: 0, skipped: 0, ignored: 0, baselined: 0, errors: [] };
  const now = new Date();
  await refreshEmptyConnections(userId);
  // Para reconocer lo que la app ya gestiona sola (nómina y traspasos propios).
  const [owner, profile, insurances, loans, debts] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
    prisma.profile.findUnique({ where: { userId }, select: { netMonthly: true, salaryAccountId: true } }),
    prisma.insurance.findMany({ where: { userId }, select: { name: true, provider: true } }),
    prisma.property.count({ where: { userId, hasMortgage: true } }),
    prisma.debt.count({ where: { userId } }),
  ]);
  // Seguros, comunidad, hipoteca y deudas ya se cuentan como gastos fijos: no se importan.
  const fixedKeywords = [...new Set(insurances.flatMap((i) => keywordsFrom(i.name, i.provider)))];
  const hasLoan = loans + debts > 0;
  const connections = await prisma.bankConnection.findMany({
    where: { userId, OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
    include: { accounts: { where: { cashAccountId: { not: null } } } },
  });

  for (const conn of connections) {
    for (const acc of conn.accounts) {
      if (opts.auto) {
        const due = !acc.lastSyncAt || now.getTime() - acc.lastSyncAt.getTime() >= AUTO_MIN_INTERVAL_MS;
        if (!due) continue;
      }
      if ((coolingDown.get(acc.id) ?? 0) > now.getTime() && opts.auto) continue;
      result.accounts++;
      try {
        const key = acc.iban ?? acc.label ?? acc.uid;
        const cashId = acc.cashAccountId;

        // Cuentas sincronizadas con la versión anterior: lo ya importado sirve de punto de partida.
        const syncedFrom = acc.syncedFrom ?? acc.lastSyncAt;

        if (!syncedFrom) {
          // Primera sincronización: solo punto de partida (sin importar nada).
          const todays = await fetchTransactions(acc.uid, ymd(now));
          const baselineIds = todays
            .map((t) => mapBankTransaction(t, key, { includePending: true })?.externalId)
            .filter((id): id is string => Boolean(id));
          await prisma.bankAccount.update({
            where: { id: acc.id },
            data: { syncedFrom: now, baselineIds, lastSyncAt: now, lastError: null },
          });
          await setBalance(userId, cashId, acc.uid, acc.currency);
          result.baselined++;
          continue;
        }

        const floor = startOfDay(syncedFrom);
        const wanted = new Date((acc.lastSyncAt ?? syncedFrom).getTime() - OVERLAP_DAYS * DAY);
        const from = wanted < floor ? floor : startOfDay(wanted);
        const baseline = new Set(acc.baselineIds);
        const raw = await fetchTransactions(acc.uid, ymd(from));
        const mapped = raw
          .map((t) => mapBankTransaction(t, key))
          .filter((m): m is NonNullable<typeof m> => m !== null)
          .filter((m) => m.date >= floor && !baseline.has(m.externalId))
          .filter((m) => {
            const why = ignoreReason(m, {
              ownName: owner?.name ?? null,
              netMonthly: profile?.netMonthly ?? 0,
              isSalaryAccount: Boolean(cashId) && cashId === profile?.salaryAccountId,
              fixedKeywords,
              hasLoan,
            });
            if (why) result.ignored++;
            return !why;
          });

        const created = await prisma.transaction.createMany({
          data: mapped.map((m) => ({
            userId,
            type: m.type,
            kind: m.kind,
            amount: m.amount,
            currency: m.currency,
            date: m.date,
            description: m.description,
            accountId: cashId,
            externalId: m.externalId,
          })),
          skipDuplicates: true,
        });
        result.imported += created.count;
        result.skipped += mapped.length - created.count;

        // Saldo: se fija DESPUÉS de importar, así `updatedAt` queda posterior a los
        // movimientos recién creados y el panel no los suma otra vez al saldo.
        await setBalance(userId, cashId, acc.uid, acc.currency);
        await prisma.bankAccount.update({
          where: { id: acc.id },
          data: { syncedFrom: syncedFrom, lastSyncAt: now, lastError: null },
        });
      } catch (e) {
        const limited = e instanceof BankApiError && e.status === 429;
        if (limited) coolingDown.set(acc.id, now.getTime() + RATE_LIMIT_COOLDOWN_MS);
        const msg = limited
          ? "El banco ha alcanzado su límite de consultas al día. Se reintentará más tarde."
          : e instanceof Error
            ? e.message
            : "error desconocido";
        result.errors.push(`${conn.aspsp}: ${msg}`);
        await prisma.bankAccount.update({ where: { id: acc.id }, data: { lastError: msg.slice(0, 200) } });
      }
    }
  }
  return result;
}

async function setBalance(userId: string, cashId: string | null, uid: string, currency: string) {
  if (!cashId) return;
  const balance = pickBalance(await fetchBalances(uid), currency);
  if (balance != null) {
    await prisma.cashAccount.updateMany({ where: { id: cashId, userId }, data: { balance } });
  }
}

export async function syncAllUsers(): Promise<{ users: number; imported: number; errors: number }> {
  const rows = await prisma.bankConnection.findMany({ distinct: ["userId"], select: { userId: true } });
  let imported = 0;
  let errors = 0;
  for (const { userId } of rows) {
    const r = await syncUserBanks(userId);
    imported += r.imported;
    errors += r.errors.length;
  }
  return { users: rows.length, imported, errors };
}
