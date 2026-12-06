// Página no encontrada con el lenguaje de la portada (referencia: wafer.ai): canaletas grises con trama,
// la columna clara entre filetes con su rótulo mono, el titular liviano y una sola acción azul de vuelta al
// inicio. Abajo, como en el pie de la portada, un "404" hecho de puntos y el horizonte del cielo de mosaico.
import { IconoFlechaDerecha } from "@/components/iconos";
import { CieloMosaico } from "@/components/landing/mosaico";
import { Rotulo } from "@/components/landing/oscuro";
import { CampoPuntos } from "@/components/landing/puntos";
import { BarraPublica } from "@/components/navegacion";
import { Boton } from "@/components/ui";

export default function NoEncontrada() {
  return (
    <div className="portada-hoja flex min-h-[100dvh] flex-col">
      <BarraPublica />
      <main className="relative mx-auto flex w-full max-w-[1280px] flex-1 flex-col border-x border-t border-linea bg-[#f8f9fb] text-tinta">
        <Rotulo>Error 404</Rotulo>

        <section aria-labelledby="no-existe" className="px-5 pt-14 pb-10 sm:px-10 sm:pt-20 lg:px-[72px] lg:pt-24">
          <p className="portada-mono inline-flex items-center gap-2 text-suave">
            <span className="h-1.5 w-1.5 rounded-full bg-acento" aria-hidden="true" />
            Página no encontrada
          </p>
          <h1 id="no-existe" className="portada-h1 mt-5 max-w-[14ch] text-tinta">
            Esta página no existe
          </h1>
          <p className="mt-5 max-w-[46ch] text-[16px] leading-relaxed text-pretty text-suave sm:text-[17px]">
            Puede que el enlace esté incompleto o que la página ya no esté. Desde el inicio puedes entrar a tu cuenta.
          </p>
          <Boton href="/" direccion="atras" className="group mt-8 w-full sm:w-fit">
            <IconoFlechaDerecha className="h-4 w-4 rotate-180 transition-transform duration-200 group-hover:-translate-x-0.5" />
            Volver al inicio
          </Boton>
        </section>

        {/* "404" de puntos grises azulados, dentro de la columna (como el "quita" del pie) */}
        <div aria-hidden="true" className="relative mt-auto h-[clamp(210px,24vw,330px)]">
          <CampoPuntos modo="texto" texto="404" paso={4} color="146,164,214" />
        </div>
      </main>

      {/* El cielo de la portada como horizonte, a sangre completa */}
      <div aria-hidden="true" className="relative h-[84px] flex-none overflow-hidden border-t border-linea sm:h-[104px]">
        <CieloMosaico tono="color" celda={4} posicion={[0.5, 0.86]} />
      </div>
    </div>
  );
}
