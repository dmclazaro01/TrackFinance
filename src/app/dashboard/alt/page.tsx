import { redirect } from "next/navigation";
import { after } from "next/server";
import { auth } from "@/auth";
import { loadPortfolio } from "@/lib/portfolio";
import { getSnapshots } from "@/lib/snapshots";
import { syncUserBanksIfDue } from "@/lib/bankSync";
import { monthBaseFrom } from "@/components/alt/format";
import AltDashboard from "@/components/alt/AltDashboard";
import { SignOutButton } from "@/components/SignOutButton";

export const dynamic = "force-dynamic";

/** Alternativa de diseño del panel (aspecto «Serie Europa»), sobre los mismos
 *  datos reales que /dashboard. Protegida por el mismo proxy de sesión. */
export default async function AltDashboardPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const userId = session.user.id;
  const snapshot = await loadPortfolio(userId);
  // Variación mensual: contra la última foto diaria del mes anterior, si existe.
  const monthBase = monthBaseFrom(await getSnapshots(userId, 75).catch(() => []));

  after(() => syncUserBanksIfDue(userId).catch((e) => console.warn("[bank] sincronización automática:", e)));

  return (
    <AltDashboard
      initial={snapshot}
      monthBase={monthBase}
      user={{ name: session.user.name, email: session.user.email, image: session.user.image }}
      signOutSlot={<SignOutButton />}
    />
  );
}
