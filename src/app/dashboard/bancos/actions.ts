"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { syncUserBanks } from "@/lib/bankSync";

async function requireUser() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("No autenticado");
  return session.user.id;
}

/** Enlaza una cuenta bancaria con una cuenta de efectivo (o la desenlaza). */
export async function linkBankAccount(formData: FormData): Promise<void> {
  const userId = await requireUser();
  const bankAccountId = String(formData.get("bankAccountId") ?? "");
  const cash = String(formData.get("cashAccountId") ?? "");
  const owns = await prisma.bankAccount.findFirst({
    where: { id: bankAccountId, connection: { userId } },
    select: { id: true },
  });
  if (!owns) return;
  if (cash) {
    const mine = await prisma.cashAccount.findFirst({ where: { id: cash, userId }, select: { id: true } });
    if (!mine) return;
  }
  await prisma.bankAccount.update({ where: { id: bankAccountId }, data: { cashAccountId: cash || null } });
  revalidatePath("/dashboard/bancos");
}

export async function syncBanksNow(): Promise<void> {
  const userId = await requireUser();
  await syncUserBanks(userId);
  revalidatePath("/dashboard/bancos");
  revalidatePath("/dashboard");
}

/** Borra la conexión de la app (los movimientos ya importados se conservan). */
export async function disconnectBank(formData: FormData): Promise<void> {
  const userId = await requireUser();
  await prisma.bankConnection.deleteMany({ where: { id: String(formData.get("connectionId") ?? ""), userId } });
  revalidatePath("/dashboard/bancos");
}
