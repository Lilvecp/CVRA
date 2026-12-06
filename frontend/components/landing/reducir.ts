"use client";

/**
 * useReducirMovimiento(): como useReducedMotion de motion, pero devuelve false en el servidor y durante la
 * hidratación, y el valor real recién después de montar. Así el primer render del cliente calza con el
 * HTML del servidor (que no conoce prefers-reduced-motion) y no hay error de hidratación.
 */
import { useReducedMotion } from "motion/react";
import { useSyncExternalStore } from "react";

const nada = () => () => {};

export function useReducirMovimiento(): boolean {
  const reducir = useReducedMotion();
  const montado = useSyncExternalStore(
    nada,
    () => true,
    () => false,
  );
  return montado ? Boolean(reducir) : false;
}
