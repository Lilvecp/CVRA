import type { Metadata, Viewport } from "next";
import { Geist_Mono, Onest, Overpass } from "next/font/google";
import { Movimiento } from "@/components/movimiento";
import { Navegacion } from "@/components/navegacion";
import { Suspense } from "react";
import "./globals.css";

// Overpass (letra de carretera) para titulares y cifras; Onest para leer; Geist Mono solo para RUT e ids.
const display = Overpass({ variable: "--f-display", subsets: ["latin"] });
const cuerpo = Onest({ variable: "--f-cuerpo", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--f-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  // Cada pantalla pone un título corto ("Empezar") y el template agrega la marca.
  title: { default: "Quita · La ley, de tu lado", template: "%s · Quita" },
  description: "Diagnóstico gratis de tus deudas: semáforo, plan de opciones y repactación antes de que te demanden.",
};

export const viewport: Viewport = {
  themeColor: "#F4F5FB",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${display.variable} ${cuerpo.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Movimiento>
          <Suspense fallback={<div className="h-16" aria-hidden="true" />}>
            <Navegacion />
          </Suspense>
          {children}
        </Movimiento>
      </body>
    </html>
  );
}
