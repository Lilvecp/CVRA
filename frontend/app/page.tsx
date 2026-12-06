// Portada de Quita (spec 8.1). Server Component: compone las islas cliente de components/landing.
import { BandaSoloParaTi } from "@/components/landing/banda";
import { BandaCifras } from "@/components/landing/cifras";
import { Guardia } from "@/components/landing/guardia";
import { HeroPortada } from "@/components/landing/hero";
import { LeyDecide } from "@/components/landing/ley";
import { Pie } from "@/components/landing/pie";
import { Precio } from "@/components/landing/precio";
import { Ruta } from "@/components/landing/ruta";
import { Transicion } from "@/components/movimiento";
import { BarraPublica } from "@/components/navegacion";

export default function Portada() {
  return (
    <>
      <BarraPublica />
      <Transicion>
        <div>
          <main>
            <HeroPortada />
            <BandaCifras />
            <Ruta />
            <LeyDecide />
            <BandaSoloParaTi />
            <Guardia />
            <Precio />
          </main>
          <Pie />
        </div>
      </Transicion>
    </>
  );
}
