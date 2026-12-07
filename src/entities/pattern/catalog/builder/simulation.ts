/*
 * The scenes replay the recorded runs (recordedRuns.ts): the twelve call sites of the lab, the
 * values each one writes, which ones stop compiling when a setting is added, what the sites that
 * ask for 0 retries get, and what building one client costs. Nothing here is random; call sites
 * light up in the order they are drawn.
 *
 * Thumbnail scenario (THUMBNAIL): two rows of twelve call-site cells under a library box. A new
 * setting is added to the library. Top row, positional constructor: every cell turns red. Bottom
 * row, builder: every cell stays green. The viewer should notice that only the positional call
 * sites break.
 */
import {
  CALL_SITES,
  RECORDED,
  SETTINGS,
  VARIANTS,
  ZERO_RETRY_SITES,
  wantedValues,
  type Setting,
  type Variant,
} from "@/entities/pattern/catalog/builder/recordedRuns";

/** One call site as a scene draws it: the values it writes, and which of them it wanted. */
export interface SiteCell {
  readonly service: string;
  /** One slot per value written, in order: base URL, then each setting. */
  readonly slots: readonly ("wanted" | "default")[];
}

const slotsOf = (variant: Variant, wants: readonly Setting[]): SiteCell["slots"] =>
  variant === "positional"
    ? ["wanted", ...SETTINGS.map((setting) => (wants.includes(setting) ? "wanted" : "default"))]
    : ["wanted", ...wants.map(() => "wanted" as const)];

export function siteCells(variant: Variant): SiteCell[] {
  return CALL_SITES.map((site) => ({ service: site.service, slots: slotsOf(variant, site.wants) }));
}

/** Values written at the call sites, from the cells (equal to the recorded go/ast count). */
export const valuesWritten = (variant: Variant): number =>
  siteCells(variant).reduce((sum, cell) => sum + cell.slots.length, 0);

/** Does the call site stop compiling once the setting is added? Every positional one does. */
export const breaksOnAdd = (variant: Variant): boolean => RECORDED.added[variant].broken > 0;

/** The retries a call site ends up with, where it asked for 0; undefined elsewhere. */
export function zeroRetryOutcome(variant: Variant, service: string): number | undefined {
  const index = (ZERO_RETRY_SITES as readonly string[]).indexOf(service);
  return index < 0 ? undefined : RECORDED.retriesAskedZero[variant][index];
}

/** Extra nanoseconds per client built, compared with the positional constructor. */
export const extraNs = (variant: Variant): number =>
  Math.round((RECORDED.bench[variant].ns - RECORDED.bench.positional.ns) * 100) / 100;

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "positional" | "addParam" | "config" | "builder" | "bench" | "tsOptions";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { count, added, retriesAskedZero, bench, ts, escape } = RECORDED;
  switch (scene) {
    case "positional":
      return ok(
        valuesWritten("positional") === count.positional.values &&
          valuesWritten("builder") === wantedValues() &&
          count.positional.values > count.config.values,
      );
    case "addParam":
      return ok(
        added.positional.broken === count.positional.sites &&
          ts.added.positional === count.positional.sites,
      );
    case "config":
      return ok(added.config.broken === 0 && retriesAskedZero.config.every((n) => n > 0));
    case "builder":
      return ok(
        added.builder.broken === 0 &&
          retriesAskedZero.builder.every((n) => n === 0) &&
          count.builder.libLines > count.positional.libLines,
      );
    case "bench":
      return ok(
        VARIANTS.every((variant) => bench[variant].allocs === bench.positional.allocs) &&
          extraNs("funcopts") > 0 &&
          escape.closuresToHeap === 0,
      );
    case "tsOptions":
      return ok(
        ts.added.options === 0 &&
          ts.loose.errors === 0 &&
          ts.exact.errors > 0 &&
          ts.runtimeLoose === "undefined",
      );
  }
}
