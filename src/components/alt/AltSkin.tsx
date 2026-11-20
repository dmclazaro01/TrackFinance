import type { ReactNode } from "react";
import { Hanken_Grotesk } from "next/font/google";
import "./alt.css";

// Una sola familia para toda la interfaz (cifras tabulares incluidas).
const alt = Hanken_Grotesk({
  variable: "--font-alt",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

/** Contenedor del aspecto «Serie Europa». Redefine los tokens dentro de sí
 *  mismo (ver alt.css); `data-skin` hace que las gráficas lean esos tokens. */
export function AltSkin({ children }: { children: ReactNode }) {
  return (
    <div data-skin="alt" className={`alt-root ${alt.variable}`}>
      {children}
    </div>
  );
}
