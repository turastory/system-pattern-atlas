/*
 * Drawing helpers shared by the chapter scenes and the card thumbnail: requests on a time strip,
 * the tenants failing right now, and the place of a chip in a cell column.
 */
import type { RecordedRequest } from "@/entities/pattern/catalog/cell-based-architecture/simulation";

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

/** Requests sent by `now` inside the strip's window. */
export const shownRequests = (
  requests: readonly RecordedRequest[],
  strip: Strip,
  now: number,
): RecordedRequest[] =>
  requests.filter((request) => request[0] >= strip.from && request[0] <= Math.min(now, strip.to));

/** Tenants whose last request sent in (now - windowMs, now] failed. */
export function failingTenants(
  requests: readonly RecordedRequest[],
  now: number,
  windowMs = 600,
): Set<number> {
  const last = new Map<number, RecordedRequest>();
  for (const request of requests)
    if (request[0] > now - windowMs && request[0] <= now) last.set(request[1], request);
  return new Set([...last].filter(([, request]) => request[3] !== 200).map(([tenant]) => tenant));
}

/** Position of the `index`th chip in a column of two chips per row. */
export const chipAt = (
  column: { readonly x: number; readonly y: number },
  index: number,
  size: { readonly w: number; readonly h: number; readonly gap: number },
) => ({
  x: column.x + (index % 2) * (size.w + size.gap),
  y: column.y + Math.floor(index / 2) * (size.h + size.gap),
});
