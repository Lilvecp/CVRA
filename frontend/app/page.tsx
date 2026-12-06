// Portada de Quita. Server Component: compone las islas cliente de components/landing.
// Orden: anuncio → héroe sobre el cielo de mosaico → cinta de sponsors → hoja técnica (canaletas grises
// y una columna clara entre filetes, referencia wafer.ai) con cómo funciona, planes, la ley, el agente,
// la prueba con tus números y el llamado final → pie con "quita" de puntos.
import { Agente } from "@/components/landing/agente";
import { Anuncio, BarraPortada } from "@/components/landing/barra";
import { ComoFunciona } from "@/components/landing/diagnostico";
import { LlamadoFinal } from "@/components/landing/final";
import { Formas } from "@/components/landing/formas";
import { HeroPortada } from "@/components/landing/hero";
import { LeyPrimero } from "@/components/landing/ley";
import { Marquesina } from "@/components/landing/marquesina";
import { Pie } from "@/components/landing/pie";
import { Prueba } from "@/components/landing/prueba";
import { Transicion } from "@/components/movimiento";

export default function Portada() {
  return (
    <div className="bg-white">
      <Anuncio />
      <BarraPortada />
      <Transicion>
        <main>
          <HeroPortada />
          <Marquesina />
          <div className="portada-hoja">
            <ComoFunciona />
            <Formas />
            <LeyPrimero />
            <Agente />
            <Prueba />
            <LlamadoFinal />
          </div>
        </main>
        <Pie />
      </Transicion>
    </div>
  );
}
