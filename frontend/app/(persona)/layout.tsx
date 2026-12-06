import { Carcasa } from "@/components/carcasa";

// Vista de la persona: su propia barra lateral, nunca la del estudio (ver proxy.ts).
export default function PersonaLayout({ children }: { children: React.ReactNode }) {
  return <Carcasa rol="persona">{children}</Carcasa>;
}
