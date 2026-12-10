import Link from "next/link";

export const metadata = { title: "Términos de uso · TrackFinance" };

export default function TerminosPage() {
  return (
    <main className="flex-1 px-6 py-16">
      <article className="card p-8 w-full max-w-2xl mx-auto space-y-4">
        <Link href="/" className="text-sm text-muted">
          ← Volver
        </Link>
        <h1 className="text-2xl font-bold">Términos de uso</h1>
        <p className="text-sm">
          TrackFinance es una herramienta de seguimiento de finanzas personales, ofrecida tal cual y sin garantías.
        </p>
        <ul className="list-disc pl-5 text-sm space-y-1">
          <li>La información mostrada es orientativa. Los valores estimados se marcan como tales.</li>
          <li>No constituye asesoramiento financiero, fiscal ni de inversión.</li>
          <li>El acceso a cuentas bancarias, si lo activas, es de solo lectura y puedes revocarlo cuando quieras.</li>
          <li>Eres responsable de la exactitud de los datos que introduces y de proteger el acceso a tu cuenta.</li>
        </ul>
      </article>
    </main>
  );
}
