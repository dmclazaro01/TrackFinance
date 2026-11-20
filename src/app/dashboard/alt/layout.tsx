import type { ReactNode } from "react";
import { AltSkin } from "@/components/alt/AltSkin";

export default function AltLayout({ children }: { children: ReactNode }) {
  return <AltSkin>{children}</AltSkin>;
}
