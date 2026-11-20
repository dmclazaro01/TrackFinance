"use client";

import { useEffect, useState } from "react";

// Chart colours are read from the CSS token block at runtime so the palette
// has a single source of truth (no inline hex, no generic indigo/violet).
const CHART_TOKENS = [
  "--chart-1",
  "--chart-2",
  "--chart-3",
  "--chart-4",
  "--chart-5",
] as const;

export function useThemeColors() {
  const [colors, setColors] = useState({
    pie: ["#0000", "#0000", "#0000", "#0000", "#0000"],
    grid: "#0000",
    accent: "#0000",
    negative: "#0000",
    positive: "#0000",
    invested: "#0000",
    muted: "#0000",
  });
  useEffect(() => {
    const readColors = () => {
      // Un aspecto alternativo (p. ej. /dashboard/alt) redefine los tokens en su
      // contenedor [data-skin]; sin él, se leen los de <html> como siempre.
      const root = document.querySelector("[data-skin]") ?? document.documentElement;
      const s = getComputedStyle(root);
      const read = (v: string) => s.getPropertyValue(v).trim();
      setColors({
        pie: CHART_TOKENS.map((t) => read(t)),
        grid: read("--chart-grid"),
        accent: read("--accent"),
        negative: read("--negative"),
        positive: read("--positive"),
        invested: read("--chart-2"),
        muted: read("--muted"),
      });
    };
    readColors();
    // Re-read when the theme (data-theme on <html>) changes.
    const obs = new MutationObserver(readColors);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => obs.disconnect();
  }, []);
  return colors;
}
