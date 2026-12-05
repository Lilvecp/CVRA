import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Serif } from "next/font/google";
import { Movimiento } from "@/components/movimiento";
import "./globals.css";

const cuerpo = IBM_Plex_Sans({ variable: "--f-cuerpo", subsets: ["latin"], weight: ["400", "500", "600"] });
const titulo = IBM_Plex_Serif({ variable: "--f-titulo", subsets: ["latin"], weight: ["500", "600"] });
const mono = IBM_Plex_Mono({ variable: "--f-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "Defensor · La ley, de tu lado",
  description: "Software de defensa legal para estudios que defienden deudores.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${cuerpo.variable} ${titulo.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Movimiento>{children}</Movimiento>
      </body>
    </html>
  );
}
