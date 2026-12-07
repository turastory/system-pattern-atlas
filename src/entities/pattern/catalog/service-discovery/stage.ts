/*
 * Drawing helpers shared by the chapter scenes and the card thumbnail: both place recorded
 * requests on a time strip, one lane per instance.
 */
import type { RecordedRequest } from "@/entities/pattern/catalog/service-discovery/simulation";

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

/** Recorded ms as seconds with two decimals: "1.69s". */
export const seconds = (ms: number): string => `${(ms / 1000).toFixed(2)}s`;
