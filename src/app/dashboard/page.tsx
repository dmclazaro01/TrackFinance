import { redirect } from "next/navigation";
import { after } from "next/server";
import { auth } from "@/auth";
import { loadPortfolio } from "@/lib/portfolio";
import { recordSnapshot } from "@/lib/snapshots";
import Dashboard from "@/components/Dashboard";
import { SignOutButton } from "@/components/SignOutButton";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const userId = session.user.id;
  const snapshot = await loadPortfolio(userId);
  // Foto diaria del patrimonio real, tras enviar la página (no retrasa el render).
  after(() =>
    recordSnapshot(userId, snapshot.summary, { stale: snapshot.stalePrices.length > 0 }).catch(
      (e) => console.warn("[snapshots] no se pudo guardar:", e),
    ),
  );

  return (
    <Dashboard
      initial={snapshot}
      user={{
        name: session.user.name,
        email: session.user.email,
        image: session.user.image,
      }}
      signOutSlot={<SignOutButton />}
    />
  );
}
