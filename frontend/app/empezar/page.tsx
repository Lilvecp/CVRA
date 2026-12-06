// Asistente para empezar (spec 8.2): cobradores, informe y análisis narrado, en una sola URL.
// El borrador de la portada se lee en el cliente (sessionStorage), sin useSearchParams.
import type { Metadata } from "next";
import { Asistente } from "@/components/inicio/asistente";

export const metadata: Metadata = {
  title: "Empezar",
};

export default function Empezar() {
  return <Asistente />;
}
