import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaClass: typeof PrismaClient | undefined;
  prismaPoolMax: number | undefined;
};

// Supabase en modo sesión admite sólo 15 conexiones para TODO el proyecto
// (dev local + cada instancia serverless de Vercel). El pool de `pg` abre hasta
// 10 por defecto, así que un solo proceso podía agotarlo y las demás consultas
// fallaban con EMAXCONNSESSION. Con 5 por proceso sobra para las consultas en
// paralelo del panel (las que no caben esperan turno) y queda margen.
const POOL_MAX = Math.max(1, Number(process.env.DATABASE_POOL_MAX) || 5);

function createClient() {
  const adapter = new PrismaPg({
    connectionString,
    max: POOL_MAX,
    idleTimeoutMillis: 10_000, // libera pronto las conexiones ociosas
  });
  return new PrismaClient({ adapter });
}

// En desarrollo la instancia se reutiliza entre recargas (HMR) para no abrir un
// pool nuevo en cada cambio. Pero si `prisma generate` regenera el cliente tras
// un cambio de esquema, la instancia guardada no conoce los modelos nuevos
// ("Unknown field …"): se detecta porque la clase ya no es la misma y se sustituye.
function getClient(): PrismaClient {
  const cached = globalForPrisma.prisma;
  // También se sustituye si cambia el tamaño del pool (así un ajuste de
  // DATABASE_POOL_MAX o de este fichero entra sin reiniciar `next dev`).
  if (
    cached &&
    globalForPrisma.prismaClass === PrismaClient &&
    globalForPrisma.prismaPoolMax === POOL_MAX
  ) {
    return cached;
  }
  void cached?.$disconnect();
  const client = createClient();
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = client;
    globalForPrisma.prismaClass = PrismaClient;
    globalForPrisma.prismaPoolMax = POOL_MAX;
  }
  return client;
}

export const prisma = getClient();
