import { useState } from "react";

import { useReducedMotion } from "@/shared/sim/useReducedMotion";
import { useTicker } from "@/shared/sim/useTicker";

/**
 * Time within a repeating loop for catalog thumbnails: 0 up to `periodMs`, then back to 0.
 * With reduced motion it stays at `stillAtMs`, the most representative moment.
 */
export function useLoopTime(periodMs: number, stillAtMs: number): number {
  const reduced = useReducedMotion();
  const [time, setTime] = useState(stillAtMs);
  useTicker(!reduced, (elapsed) => setTime((current) => (current + elapsed) % periodMs));
  return reduced ? stillAtMs : time;
}
