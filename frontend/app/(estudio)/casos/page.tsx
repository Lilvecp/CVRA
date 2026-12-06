import { Suspense } from "react";
import { Casos } from "./casos";

export default function CasosPage() {
  return (
    <Suspense>
      <Casos />
    </Suspense>
  );
}
