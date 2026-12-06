import type { Metadata } from "next";

export const metadata: Metadata = { title: "Estudio" };

export default function EstudioLayout({ children }: { children: React.ReactNode }) {
  return children;
}
