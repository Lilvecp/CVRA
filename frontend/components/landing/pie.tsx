// Pie de la portada: columnas, aviso de datos simulados, "quita" gigante hecho de puntos (un brillo lo recorre)
// y el cielo de la portada de nuevo, como horizonte.
import Link from "next/link";
import { LogoQuita } from "@/components/navegacion";
import { CampoPuntos } from "@/components/landing/puntos";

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

export function Pie() {
  return (
    <footer className="relative overflow-hidden border-t border-linea bg-white text-tinta">
      <div className="mx-auto grid max-w-[1180px] gap-12 px-4 pt-16 sm:px-8 lg:grid-cols-[1fr_auto]">
        <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
          {COLUMNAS.map((c) => (
            <div key={c.titulo} className="grid content-start gap-3">
              <p className="font-mono text-[10px] tracking-[0.14em] text-tenue uppercase">{c.titulo}</p>
              {c.enlaces.map((e) =>
                e.href.startsWith("http") ? (
                  <a key={e.texto} href={e.href} target="_blank" rel="noreferrer" className="w-fit text-[14px] text-suave hover:text-acento">
                    {e.texto}
                  </a>
                ) : e.href.startsWith("#") ? (
                  <a key={e.texto} href={e.href} className="w-fit text-[14px] text-suave hover:text-acento">
                    {e.texto}
                  </a>
                ) : (
                  <Link key={e.texto} href={e.href} className="w-fit text-[14px] text-suave hover:text-acento">
                    {e.texto}
                  </Link>
                ),
              )}
            </div>
          ))}
        </div>
        <div className="grid h-fit gap-3 rounded-[14px] border border-linea bg-fondo p-5 lg:w-[320px]">
          <LogoQuita className="h-10 w-auto" />
          <p className="text-[13px] leading-relaxed text-suave">
            Demo hecha en Hack Infra Futuro 2026. Todos los casos, montos y abogados que ves son <span className="font-semibold text-alerta">datos simulados</span>; los pagos corren en el sandbox de Payku.
          </p>
        </div>
      </div>
      <p className="mx-auto mt-12 max-w-[1180px] px-4 text-[12px] text-tenue sm:px-8">© 2026 Quita · Santiago, Chile. Quita no vende créditos ni cobra a los acreedores.</p>
      <div className="relative mt-6 h-[22vw] max-h-[300px] min-h-[120px]">
        <CampoPuntos modo="texto" texto="quita" paso={5} color="1,72,246" />
      </div>
      {/* El cielo de la portada vuelve al final, como horizonte */}
      <div aria-hidden="true" className="relative -mt-[6vw] h-[18vw] max-h-[240px] min-h-[110px] bg-[url(/portada/cielo.jpg)] bg-cover bg-[center_bottom] [mask-image:linear-gradient(180deg,transparent,#000_45%)]" />
    </footer>
  );
}
