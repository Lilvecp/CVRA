"use client";

// C-13: si la API ya no tiene el caso (Render se reinició con un deploy, D71), la persona ve una
// pantalla amable con una salida, en vez del 404 genérico. Lo avisa `api()` con EVENTO_CASO_PERDIDO.
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Boton } from "@/components/ui";
import { PantallaPersona } from "@/components/quita";
import { EVENTO_CASO_PERDIDO } from "@/lib/api";
import { olvidarCasoGuardado } from "@/lib/quita";
import { CASO_EJEMPLO } from "@/lib/sesion";

export function CasoVigente({ children }: { children: React.ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const [perdido, setPerdido] = useState<string | null>(null);

  useEffect(() => {
    const alPerder = (e: Event) => {
      const caso = (e as CustomEvent<string>).detail;
      if (caso !== id) return;
      olvidarCasoGuardado(caso);
      setPerdido(caso);
    };
    window.addEventListener(EVENTO_CASO_PERDIDO, alPerder);
    return () => window.removeEventListener(EVENTO_CASO_PERDIDO, alPerder);
  }, [id]);

  if (perdido !== id) return children;
  // La cuenta demo vuelve a crear su caso al entrar; un caso propio se arma de nuevo desde /empezar.
  const demo = id === CASO_EJEMPLO;
  return (
    <PantallaPersona lateral={false}>
      <h1 className="titular">Tu caso de demo se reinició</h1>
      <p className="text-suave">
        La demo vuelve a empezar cada vez que publicamos una versión nueva. Tus datos de ejemplo están a un clic: no hace falta
        escribir nada.
      </p>
      <Boton href={demo ? "/entrar?rol=persona" : "/empezar"} className="mt-2 w-full sm:w-fit">
        {demo ? "Entrar de nuevo a la demo" : "Empezar de nuevo"}
      </Boton>
    </PantallaPersona>
  );
}
