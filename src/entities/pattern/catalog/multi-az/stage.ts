/*
 * Drawing helpers shared by the chapter scenes and the card thumbnail: both bin recorded requests
 * per second on a time strip and place pods in three zone boxes.
 */
import type { RecordedRequest } from "@/entities/pattern/catalog/multi-az/simulation";

/** A time strip: left end, width and the recorded ms window it shows. */
export interface Strip {
  readonly x: number;
  readonly w: number;
  readonly from: number;
  readonly to: number;
}

export const stripX = (strip: Strip, ms: number): number =>
  strip.x +
  (Math.max(0, Math.min(ms - strip.from, strip.to - strip.from)) / (strip.to - strip.from)) *
    strip.w;

export interface Bin {
  readonly from: number;
  readonly ok: number;
  readonly slow: number;
  readonly failed: number;
}

/**
 * Requests sent in [from, min(now, to)) counted per `binMs`: answered fast, answered slower than
 * `slowMs`, and failed (no answer or not 200).
 */
export function binRequests(
  requests: readonly RecordedRequest[],
  strip: Pick<Strip, "from" | "to">,
  now: number,
  binMs: number,
  slowMs = Infinity,
): Bin[] {
  const bins: Bin[] = [];
  for (let from = strip.from; from < Math.min(now, strip.to); from += binMs) {
    const own = requests.filter(
      (request) => request[0] >= from && request[0] < Math.min(from + binMs, now),
    );
    const failed = own.filter((request) => request[2] !== 200).length;
    const slow = own.filter((request) => request[2] === 200 && request[3] > slowMs).length;
    bins.push({ from, ok: own.length - failed - slow, slow, failed });
  }
  return bins;
}

/** Recorded ms as seconds with one decimal: "16.4s". */
export const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)}s`;

/** Where pod `slot` of a zone box sits: up to 3 per row, centred in the box. */
export function podSlot(
  box: { readonly x: number; readonly y: number; readonly w: number },
  slot: number,
  size: number,
  gap: number,
): { x: number; y: number } {
  const row = Math.floor(slot / 3);
  const col = slot % 3;
  const width = 3 * size + 2 * gap;
  return {
    x: box.x + (box.w - width) / 2 + col * (size + gap) + size / 2,
    y: box.y + row * (size + gap) + size / 2,
  };
}
