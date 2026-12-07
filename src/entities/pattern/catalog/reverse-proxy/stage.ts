import type { Backend } from "@/entities/pattern/catalog/reverse-proxy/simulation";
import { INK, MUTED } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Fill of a backend's marks: app-a ink, app-b grey. Neither is a state. */
export function backendFill(backend: Backend): string {
  return backend === "a" ? INK : MUTED;
}

/**
 * Where request `index` of `total` is at `progress` (0 to 1) on its way client, proxy,
 * backend: 0 not sent, 0 to 1 on the way to the proxy, 1 to 2 on to the backend, 2 arrived.
 * Each request takes two slots of the run, and a new one starts every slot.
 */
export function legAt(index: number, total: number, progress: number): number {
  const slot = 1 / (total + 1);
  return Math.min(2, Math.max(0, (progress - index * slot) / slot));
}
