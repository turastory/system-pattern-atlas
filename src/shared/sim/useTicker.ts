import { useEffect, useRef } from "react";

/**
 * Calls `onTick(elapsedMs)` once per animation frame while `running`, with the elapsed time
 * scaled by `speed`. Frames longer than `maxStepMs` (a background tab, a slow device) are cut
 * so a simulation never jumps ahead by seconds at once.
 */
export function useTicker(
  running: boolean,
  onTick: (elapsedMs: number) => void,
  { speed = 1, maxStepMs = 100 }: { readonly speed?: number; readonly maxStepMs?: number } = {},
) {
  const tick = useRef(onTick);
  tick.current = onTick;

  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last: number | undefined;
    const loop = (now: number) => {
      if (last !== undefined) tick.current(Math.min(now - last, maxStepMs) * speed);
      last = now;
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [running, speed, maxStepMs]);
}
