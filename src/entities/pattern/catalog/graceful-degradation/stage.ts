import {
  GracefulDegradationSimulation,
  PARTS,
  THUMBNAIL_SCENARIO,
  type Degradation,
  type FinishedPage,
  type Part,
  type SimulationParams,
} from "@/entities/pattern/catalog/graceful-degradation/simulation";
import type { PageBlock } from "@/shared/sim/page";
import type { Tone } from "@/shared/sim/palette";
import type { PageStatus, PartConfig } from "@/snippets/graceful-degradation/degradation";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** Left: every part essential with one timeout. Right: the nginx.conf rules. */
export const RUNS = ["off", "on"] as const satisfies readonly Degradation[];

export type FaultKind = "ok" | "slow" | "error";

/** Part settings the stage changes while the runs play (the "on" run reads them on every call). */
export type LivePart = { -readonly [K in keyof PartConfig<string>]: PartConfig<string>[K] };

export interface LiveParams extends SimulationParams {
  readonly parts: { readonly [P in Part]: LivePart };
  readonly killSwitch: Part[];
}

/** A mutable copy of the thumbnail scenario's settings, so a control can change them live. */
export function liveParams(): LiveParams {
  const { parts, killSwitch, ...rest } = THUMBNAIL_SCENARIO.base;
  return {
    ...rest,
    degradation: "on",
    parts: {
      product: { ...parts.product },
      reviews: { ...parts.reviews },
      recommendations: { ...parts.recommendations },
    },
    killSwitch: [...killSwitch],
  };
}

/** Turns the kill switch of recommendations on or off. */
export function setKillSwitch(params: LiveParams, on: boolean): void {
  params.killSwitch.splice(0);
  if (on) params.killSwitch.push("recommendations");
}

export type Runs = Record<Degradation, GracefulDegradationSimulation>;

export function faultTone(kind: FaultKind): Tone | undefined {
  return kind === "slow" ? "block" : kind === "error" ? "fail" : undefined;
}

/** Mean answer time of the pages that finished in the last second, or null. */
export function recentAnswerMs(sim: GracefulDegradationSimulation): number | null {
  const pages = sim.recent.filter((page) => page.endedAt > sim.now - 1000);
  if (pages.length === 0) return null;
  const total = pages.reduce((sum, page) => sum + page.endedAt - page.startedAt, 0);
  return Math.round(total / pages.length / 10) * 10;
}

/** How long the oldest page still loading has waited, as a share of `scaleMs`. */
export function loadingShare(sim: GracefulDegradationSimulation, scaleMs: number): number {
  const oldest = sim.inFlight[0];
  return oldest ? Math.min(1, (sim.now - oldest.startedAt) / scaleMs) : 0;
}

export function statusTone(status: PageStatus): Tone {
  return status === "failed" ? "fail" : status === "degraded" ? "block" : "on";
}

export interface BlockWords {
  readonly cached: string;
  readonly stale: (age: string) => string;
  readonly omitted: string;
}

const SHAPES: Record<Part, Pick<PageBlock, "shape" | "weight">> = {
  product: { shape: "hero", weight: 1.25 },
  reviews: { shape: "lines", weight: 0.8 },
  recommendations: { shape: "tiles", weight: 0.9 },
};

/**
 * The blocks of a finished page: live content in ink, a stale copy or the static default in
 * amber with a tag, a part left out as an empty slot. Without words (the thumbnail) no tags.
 */
export function pageBlocks(
  page: FinishedPage | undefined,
  words?: BlockWords,
  copyAgeMs?: number | null,
): PageBlock[] {
  return PARTS.map((part) => {
    const source = page?.sources[part] ?? "fresh";
    const base = SHAPES[part];
    if (source === "omitted") {
      return { ...base, tone: "idle", missing: true, ...(words ? { tag: words.omitted } : {}) };
    }
    if (source === "stale") {
      const age =
        copyAgeMs === undefined || copyAgeMs === null
          ? ""
          : `${(Math.max(0, copyAgeMs) / 1000).toFixed(1)}s`;
      return { ...base, tone: "block", ...(words ? { tag: words.stale(age) } : {}) };
    }
    if (source === "static") {
      return { ...base, tone: "block", ...(words ? { tag: "bestsellers" } : {}) };
    }
    if (source === "cached" && words) return { ...base, tone: "on", tag: words.cached };
    return { ...base, tone: "on" };
  });
}

/** The part that failed the page, if it failed. */
export function failedPart(page: FinishedPage | undefined): Part | undefined {
  return page ? PARTS.find((part) => page.sources[part] === "failed") : undefined;
}

/**
 * The thumbnail's two runs, advanced forward between frames in the 50 ms steps of
 * `replayThumbnail` (so they match its golden tests), and restarted when the loop wraps.
 */
export class ThumbnailReplay {
  private runs = ThumbnailReplay.fresh();

  private static fresh(): Runs {
    const run = (degradation: Degradation) =>
      new GracefulDegradationSimulation({ ...THUMBNAIL_SCENARIO.base, degradation });
    return { off: run("off"), on: run("on") };
  }

  at(loopMs: number): Runs {
    const step = 50;
    const target = Math.floor(loopMs / step) * step;
    if (this.runs.off.now > target) this.runs = ThumbnailReplay.fresh();
    while (this.runs.off.now + step <= target) {
      const fault = THUMBNAIL_SCENARIO.faultAt(this.runs.off.now);
      this.runs.off.advance(step, fault);
      this.runs.on.advance(step, fault);
    }
    return this.runs;
  }
}
