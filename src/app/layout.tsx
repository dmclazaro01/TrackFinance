import type { Metadata } from "next";
import Script from "next/script";
import { Geist, Geist_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { ToastHost } from "@/components/toast";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Distinctive display face paired with a refined body face (Geist).
const spaceGrotesk = Space_Grotesk({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: "TrackFinance — Seguimiento de patrimonio neto",
  description:
    "Suma inmuebles, fondos por ISIN, acciones y efectivo; resta hipotecas y deudas. Cotizaciones de Yahoo Finance y conversión de divisas.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${spaceGrotesk.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* No-flash theme init: beforeInteractive se inyecta en <head> sin warning de React. */}
        <Script src="/theme-init.js" strategy="beforeInteractive" />
        {children}
        <ToastHost />
      </body>
    </html>
  );
}
