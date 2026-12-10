import Link from "next/link";

export const metadata = { title: "Privacidad · TrackFinance" };

export default function PrivacidadPage() {
  return (
    <main className="flex-1 px-6 py-16">
      <article className="card p-8 w-full max-w-2xl mx-auto space-y-4">
        <Link href="/" className="text-sm text-muted">
          ← Volver
        </Link>
        <h1 className="text-2xl font-bold">Política de privacidad</h1>
        <p className="text-sm text-muted">
          TrackFinance es una aplicación de seguimiento de finanzas personales. Esta política describe qué datos trata y para qué.
        </p>
        <h2 className="text-lg font-semibold">Qué datos se tratan</h2>
        <ul className="list-disc pl-5 text-sm space-y-1">
          <li>Tu cuenta de Google (nombre, correo e imagen) para iniciar sesión.</li>
          <li>Los datos financieros que introduces: inversiones, inmuebles, cuentas, seguros, deudas y movimientos.</li>
          <li>
            Si conectas un banco, los saldos y movimientos de las cuentas que autorices, obtenidos a través de Enable Banking en modo de
            solo lectura. La aplicación no puede mover dinero ni iniciar pagos.
          </li>
        </ul>
        <h2 className="text-lg font-semibold">Para qué se usan</h2>
        <p className="text-sm">
          Únicamente para mostrarte tu panel financiero. No se venden, no se ceden a terceros con fines comerciales y no se usan para
          publicidad.
        </p>
        <h2 className="text-lg font-semibold">Dónde se guardan y cuánto tiempo</h2>
        <p className="text-sm">
          En la base de datos de la aplicación, asociados a tu usuario. Puedes pedir que se borren tus datos o revocar el acceso bancario
          en cualquier momento.
        </p>
        <h2 className="text-lg font-semibold">Contacto</h2>
        <p className="text-sm">Para cualquier consulta sobre tus datos, escribe a la persona que administra esta instalación.</p>
      </article>
    </main>
  );
}
