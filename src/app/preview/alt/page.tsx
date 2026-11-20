import { notFound } from "next/navigation";
import { AltSkin } from "@/components/alt/AltSkin";
import AltDashboard from "@/components/alt/AltDashboard";
import { buildPreviewSeries, buildPreviewSnapshot } from "@/lib/previewFixture";
import { monthBaseFrom } from "@/components/alt/format";

export const dynamic = "force-dynamic";

/** Vista previa del aspecto alternativo con datos de EJEMPLO. Solo en
 *  desarrollo: en producción no existe. No lee ni escribe datos reales. */
export default function PreviewAltPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const snapshot = buildPreviewSnapshot();
  const series = buildPreviewSeries(snapshot);
  return (
    <AltSkin>
      <AltDashboard
        initial={snapshot}
        monthBase={monthBaseFrom(series.snaps.map((s) => ({ day: s.day, netWorth: s.netWorth })))}
        user={{ name: "Ejemplo" }}
        preview={{ currentHref: "/preview/current" }}
        previewSeries={series}
      />
    </AltSkin>
  );
}
