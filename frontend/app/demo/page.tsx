import type { Metadata } from "next";
import { InicioDemo } from "@/components/demo/inicio-demo";

export const metadata: Metadata = { title: "Demo guiada" };

/** Punto de partida de la demo del pitch (pública: no pasa por proxy.ts). */
export default function PaginaDemo() {
  return <InicioDemo />;
}
