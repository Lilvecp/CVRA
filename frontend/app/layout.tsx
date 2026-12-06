import type { Metadata, Viewport } from "next";
import { Geist_Mono, Onest, Overpass } from "next/font/google";
import { PilotoDemo } from "@/components/demo/piloto";
import { Movimiento } from "@/components/movimiento";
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
    <html lang="es" data-scroll-behavior="smooth" className={`${display.variable} ${cuerpo.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Movimiento>
          {children}
          <PilotoDemo />
        </Movimiento>
      </body>
    </html>
  );
}
