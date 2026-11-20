import { notFound } from "next/navigation";
import Dashboard from "@/components/Dashboard";
import { buildPreviewSnapshot } from "@/lib/previewFixture";

export const dynamic = "force-dynamic";

/** El panel actual con los MISMOS datos de ejemplo que /preview/alt, para
 *  compararlos sin iniciar sesión. Solo en desarrollo. */
export default function PreviewCurrentPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Dashboard initial={buildPreviewSnapshot()} user={{ name: "Ejemplo" }} signOutSlot={null} altHref="/preview/alt" />;
}
