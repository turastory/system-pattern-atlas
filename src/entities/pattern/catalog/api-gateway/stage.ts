/*
 * Timing and paths shared by the chapter scenes and the card thumbnail: one request at a time,
 * travelling out from the client and its answer coming back.
 */
import type { GwRun, Hop } from "@/entities/pattern/catalog/api-gateway/simulation";
import type { Point } from "@/shared/sim/geometry";

/** A run plays in about this long, at most 700 ms per request. */
const PLAY_TARGET_MS = 6_000;

export const stepMsOf = (run: GwRun): number => Math.min(700, PLAY_TARGET_MS / run.hops.length);

export interface GwMoment {
  /** Requests finished. */
  readonly done: number;
  /** The request in flight and how far it has gone (0 to 1). */
  readonly current: { readonly step: number; readonly t: number } | null;
}

export function momentAt(run: GwRun, ms: number): GwMoment {
  const stepMs = stepMsOf(run);
  const total = run.hops.length;
  const step = Math.floor(ms / stepMs);
  if (step >= total) return { done: total, current: null };
  return { done: step, current: { step, t: (ms - step * stepMs) / stepMs } };
}

/**
 * Box edges the packets travel between, in the drawing's units. Packets only move on the lanes
 * between boxes, never across a box's label.
 */
export interface Anchors {
  readonly clientOut: Point;
  readonly gatewayIn: Point;
  readonly gatewayOut: Point;
  readonly gatewayDown: Point;
  readonly homeIn: Point;
  readonly homeOut: Point;
  readonly orders: Point;
  readonly users: Point;
}

export type Leg = readonly [Point, Point];

/**
 * The legs one request's packet takes on the way out, one after another, and for an aggregated
 * call the two legs from the aggregator to orders and users that run at once. Answers retrace
 * them backwards.
 */
export function legsOf(
  hop: Hop,
  anchors: Anchors,
  gateway: boolean,
): { readonly main: readonly Leg[]; readonly fan: readonly Leg[] } {
  const target = hop.stopAt;
  if (!gateway && (target === "orders" || target === "users"))
    return { main: [[anchors.clientOut, anchors[target]]], fan: [] };
  const toGateway: Leg = [anchors.clientOut, anchors.gatewayIn];
  if (target === "orders" || target === "users")
    return { main: [toGateway, [anchors.gatewayOut, anchors[target]]], fan: [] };
  if (target === "home")
    return {
      main: [toGateway, [anchors.gatewayDown, anchors.homeIn]],
      fan: [
        [anchors.homeOut, anchors.orders],
        [anchors.homeOut, anchors.users],
      ],
    };
  return { main: [toGateway], fan: [] };
}

/**
 * Where the packets are at share `t` (0 to 1) of the way out: one leg after another, then the
 * fan legs together. Each leg gets an equal share of the time.
 */
export function packetsAt(
  legs: { readonly main: readonly Leg[]; readonly fan: readonly Leg[] },
  t: number,
): { readonly leg: Leg; readonly t: number }[] {
  const slots = legs.main.length + (legs.fan.length > 0 ? 1 : 0);
  const slot = Math.min(slots - 1, Math.floor(t * slots));
  const local = Math.min(1, t * slots - slot);
  if (slot < legs.main.length) {
    const leg = legs.main[slot];
    return leg ? [{ leg, t: local }] : [];
  }
  return legs.fan.map((leg) => ({ leg, t: local }));
}

/** Share of the step spent going out; the rest is the answer coming back. */
export const OUT_SHARE = 0.55;
