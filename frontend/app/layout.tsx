import type { Metadata } from "next";
import { Geist_Mono, Onest } from "next/font/google";
import { Movimiento } from "@/components/movimiento";
import { Navegacion } from "@/components/navegacion";
import { Suspense } from "react";
import "./globals.css";

const cuerpo = Onest({ variable: "--f-cuerpo", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const mono = Geist_Mono({ variable: "--f-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "Quita · La ley, de tu lado",
  description: "Diagnóstico gratis de tus deudas: semáforo, plan de opciones y repactación antes de que te demanden.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${cuerpo.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Movimiento>
          <Suspense fallback={<div className="h-16 border-b border-linea bg-panel" />}>
            <Navegacion />
          </Suspense>
          <div className="pb-20 md:pb-0">{children}</div>
        </Movimiento>
      </body>
    </html>
  );
}
