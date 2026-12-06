import { BarraPublica } from "@/components/navegacion";
import { PanelSenal } from "@/components/senal";
import { Boton } from "@/components/ui";
import { IconoFlechaDerecha } from "@/components/iconos";

export default function NoEncontrada() {
  return (
    <>
      <BarraPublica />
      <main className="mx-auto grid w-full max-w-[640px] px-4 pt-10 pb-20 sm:px-6 sm:pt-16">
        <PanelSenal
          as="section"
          aria-labelledby="no-existe"
          className="grid gap-6 p-8 sm:p-10"
        >
          <h1 id="no-existe" className="titular text-white">
            Esta página no existe
          </h1>
          <p className="max-w-[46ch] text-white/85">
            Puede que el enlace esté incompleto o que la página ya no esté.
            Desde el inicio puedes entrar a tu cuenta.
          </p>
          <Boton
            href="/"
            variante="invertido"
            tamano="lg"
            direccion="atras"
            className="w-full sm:w-fit"
          >
            Volver al inicio
            <IconoFlechaDerecha className="h-5 w-5" />
          </Boton>
        </PanelSenal>
      </main>
    </>
  );
}
