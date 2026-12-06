// Pie de la portada (referencia: el pie de wafer.ai). Va fuera de .portada-hoja en page.tsx, así que trae su
// propia hoja: canaletas con trama y la columna clara entre filetes. Columnas de enlaces, una tarjeta con
// el aviso de datos simulados (obligatorio), el "quita" gigante hecho de puntos grises (un brillo lo
// recorre) y, a sangre completa, una franja del cielo de mosaico como horizonte.
import Link from "next/link";
import { CieloMosaico } from "@/components/landing/mosaico";
import { CampoPuntos } from "@/components/landing/puntos";
import { LogoQuita } from "@/components/navegacion";

const COLUMNAS: { titulo: string; enlaces: { texto: string; href: string }[] }[] = [
  {
    titulo: "Producto",
    enlaces: [
      { texto: "Cómo funciona", href: "#como-funciona" },
      { texto: "Planes", href: "#formas" },
      { texto: "La ley", href: "#la-ley" },
      { texto: "Tu semáforo", href: "#prueba" },
    ],
  },
  {
    titulo: "Cuenta",
    enlaces: [
      { texto: "Entrar", href: "/entrar?rol=persona" },
      { texto: "Para estudios", href: "/entrar?rol=estudio" },
    ],
  },
  {
    titulo: "Fuentes",
    enlaces: [
      { texto: "Informe de deudas CMF", href: "https://www.cmfchile.cl" },
      { texto: "Ley 19.496 (consumidor)", href: "https://www.bcn.cl/leychile/navegar?idNorma=61438" },
      { texto: "Ley 18.010 (tasa máxima)", href: "https://www.bcn.cl/leychile/navegar?idNorma=29438" },
    ],
  },
];

const ENLACE = "w-fit text-[14px] text-tinta underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:decoration-tinta/40";

function Enlace({ texto, href }: { texto: string; href: string }) {
  if (href.startsWith("http"))
    return (
      <a href={href} target="_blank" rel="noreferrer" className={ENLACE}>
        {texto}
        <span aria-hidden="true" className="ml-1 text-tenue">
          ↗
        </span>
        <span className="sr-only"> (abre en otra pestaña)</span>
      </a>
    );
  if (href.startsWith("#"))
    return (
      <a href={href} className={ENLACE}>
        {texto}
      </a>
    );
  return (
    <Link href={href} className={ENLACE}>
      {texto}
    </Link>
  );
}

export function Pie() {
  return (
    <footer className="portada-hoja relative border-t border-linea text-tinta">
      <div className="relative mx-auto max-w-[1280px] border-x border-linea bg-[#f8f9fb]">
        <div className="px-5 pt-16 sm:px-10 lg:px-[72px] lg:pt-20">
          <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-16">
            <nav aria-label="Pie de página" className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3">
              {COLUMNAS.map((c) => (
                <div key={c.titulo} className={`grid content-start gap-5 ${c.titulo === "Fuentes" ? "col-span-2 sm:col-span-1" : ""}`}>
                  <p className="portada-mono text-tenue">{c.titulo}</p>
                  <ul className="grid gap-3">
                    {c.enlaces.map((e) => (
                      <li key={e.texto}>
                        <Enlace {...e} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>

            <aside aria-label="Sobre esta demo" className="h-fit rounded-lg border border-linea bg-white p-5">
              <LogoQuita className="h-8 w-auto" />
              <p className="mt-4 text-[13px] leading-relaxed text-suave">
                Demo hecha en Hack Infra Futuro 2026. Todos los casos, montos y abogados que ves son <span className="font-medium text-alerta">datos simulados</span>; los pagos corren en el
                sandbox de Payku.
              </p>
            </aside>
          </div>

          <p className="mt-14 text-[12px] leading-relaxed text-tenue lg:mt-16">© 2026 Quita · Santiago, Chile. Quita no vende créditos ni cobra a los acreedores.</p>
        </div>

        {/* "quita" de puntos grises, dentro de la columna */}
        <div aria-hidden="true" className="relative mt-6 h-[clamp(150px,34vw,470px)]">
          <CampoPuntos modo="texto" texto="quita" paso={4} color="160,166,178" />
        </div>
      </div>

      {/* El cielo de la portada vuelve al final, como horizonte (a sangre completa) */}
      <div aria-hidden="true" className="relative h-[92px] overflow-hidden border-t border-linea sm:h-[116px] lg:h-[132px]">
        <CieloMosaico tono="color" celda={4} posicion={[0.5, 0.86]} />
      </div>
    </footer>
  );
}
