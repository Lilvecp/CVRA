import { Carcasa } from "@/components/carcasa";

// Vista del estudio: su propia barra lateral, nunca la de la persona (ver proxy.ts).
export default function EstudioCarcasaLayout({ children }: { children: React.ReactNode }) {
  return <Carcasa rol="estudio">{children}</Carcasa>;
}
