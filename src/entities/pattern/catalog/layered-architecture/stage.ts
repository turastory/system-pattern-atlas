/*
 * Timing and layout shared by the chapter scenes and the card thumbnail: one beat at a time,
 * boxes placed in horizontal bands (presentation, business, data access, database).
 */
import {
  BANDS,
  type Box,
  type Scene,
} from "@/entities/pattern/catalog/layered-architecture/simulation";
import type { Point } from "@/shared/sim/geometry";

export const BEAT_MS = 900;

export const playMs = (scene: Scene): number => scene.beats.length * BEAT_MS;

export interface Moment {
  /** Beats finished. */
  readonly done: number;
  /** The beat in progress and how far it has gone (0 to 1). */
  readonly current: { readonly index: number; readonly t: number } | null;
}

export function momentAt(scene: Scene, ms: number): Moment {
  const index = Math.floor(ms / BEAT_MS);
  if (index >= scene.beats.length) return { done: scene.beats.length, current: null };
  return { done: index, current: { index, t: (ms - index * BEAT_MS) / BEAT_MS } };
}

export interface Frame {
  readonly x: number;
  readonly w: number;
  readonly top: number;
  readonly bandH: number;
  /** Vertical gap between bands and horizontal gap between boxes. */
  readonly gap: number;
  /** Width of the database box. */
  readonly dbW: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export const bandY = (frame: Frame, band: Box["band"]): number =>
  frame.top + BANDS.indexOf(band) * (frame.bandH + frame.gap);

export function rectOf(frame: Frame, item: Box): Rect {
  const y = bandY(frame, item.band);
  const span = item.span ?? 1;
  const h = span * frame.bandH + (span - 1) * frame.gap;
  if (item.band === "db") return { x: frame.x + (frame.w - frame.dbW) / 2, y, w: frame.dbW, h };
  const w = (frame.w - (item.cols - 1) * frame.gap) / item.cols;
  return { x: frame.x + item.col * (w + frame.gap), y, w, h };
}

export function layout(scene: Scene, frame: Frame): Record<string, Rect> {
  return Object.fromEntries(scene.boxes.map((item) => [item.id, rectOf(frame, item)]));
}

/**
 * The points a call travels through: from the bottom of each box to the top of the next. A hop
 * that skips the business layer goes down through the free column 0 of that band.
 */
export function pathPoints(scene: Scene, frame: Frame, path: readonly string[]): Point[] {
  const rects = layout(scene, frame);
  const bands = Object.fromEntries(scene.boxes.map((item) => [item.id, item.band]));
  const business = scene.boxes.find((item) => item.band === "business");
  const points: Point[] = [];
  path.forEach((id, i) => {
    const rect = rects[id];
    if (!rect) return;
    const next = path[i + 1];
    const skip = bands[id] === "presentation" && next !== undefined && bands[next] === "data";
    const freeX = business
      ? rectOf(frame, { ...business, col: 0 }).x + rectOf(frame, { ...business, col: 0 }).w / 2
      : rect.x + rect.w / 2;
    const prev = points.at(-1);
    const cx =
      prev && bands[path[i - 1] ?? ""] === "presentation" && bands[id] === "data"
        ? freeX
        : rect.x + rect.w / 2;
    if (i > 0) points.push([cx, rect.y]);
    if (next !== undefined) points.push([skip ? freeX : rect.x + rect.w / 2, rect.y + rect.h]);
  });
  return points;
}
