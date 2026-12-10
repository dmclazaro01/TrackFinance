import type { ReactNode } from "react";
import { JetBrains_Mono, Schibsted_Grotesk } from "next/font/google";
import "./alt.css";

// Reparto de taste-skill para una app fintech: Schibsted Grotesk para texto y
// títulos (400, 500 en botones y etiquetas) y JetBrains Mono para las cifras.
const text = Schibsted_Grotesk({
  variable: "--font-lm",
  subsets: ["latin"],
  weight: ["400", "500"],
});
const mono = JetBrains_Mono({
  variable: "--font-lm-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

/** Contenedor del aspecto «Libro mayor». Redefine los tokens dentro de sí
 *  mismo (ver alt.css); `data-skin` hace que las gráficas lean esos tokens. */
export function AltSkin({ children }: { children: ReactNode }) {
  return (
    <div data-skin="alt" className={`alt-root ${text.variable} ${mono.variable}`}>
      {children}
    </div>
  );
}

