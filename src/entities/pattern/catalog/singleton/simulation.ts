/*
 * The scenes replay the recorded runs (recordedRuns.ts): connections opened per request or
 * shared, how often unsynchronized lazy init built more than one instance, the race detector's
 * verdict, and which -shuffle seeds failed with a singleton flag store and with an injected one.
 * Nothing here is random; marks light up in the order they are drawn.
 *
 * Thumbnail scenario (THUMBNAIL): two rows of twenty seed cells. The tests run with -shuffle
 * seeds 1 to 20. Top row, tests sharing a singleton flag store: 12 cells turn red, 8 green.
 * Bottom row, each test passing in its own store: all 20 turn green. The viewer should notice
 * that only the shared instance makes the result depend on the order.
 */
import { RECORDED } from "@/entities/pattern/catalog/singleton/recordedRuns";

export type Store = "global" | "injected";

/** Seed 1 to 20 with whether the package's tests passed under it. */
export function seedResults(store: Store): { readonly seed: number; readonly pass: boolean }[] {
  const failing = new Set<number>(RECORDED.order.shuffle[store].failingSeeds);
  return Array.from({ length: RECORDED.order.seeds }, (_, index) => ({
    seed: index + 1,
    pass: !failing.has(index + 1),
  }));
}

/**
 * The tests of the together run in file order, and whether each passed: with the singleton the
 * test that enables the flag leaves it on for the next one.
 */
export function togetherRun(store: Store): { readonly test: string; readonly pass: boolean }[] {
  let flagOn = false;
  return [
    { test: "ClassicFlowByDefault", wantsFlag: false, sets: false },
    { test: "NewFlowWhenEnabled", wantsFlag: true, sets: true },
    { test: "ReceiptV1ByDefault", wantsFlag: false, sets: false },
  ].map(({ test, wantsFlag, sets }) => {
    const seen = store === "global" ? flagOn || sets : sets;
    if (store === "global" && sets) flagOn = true;
    return { test, pass: seen === wantsFlag };
  });
}

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "perRequest" | "shared" | "race" | "once" | "order" | "injected";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { conns, trials, race, order, lint } = RECORDED;
  switch (scene) {
    case "perRequest":
      return ok(conns.perRequest === conns.requests);
    case "shared":
      return ok(conns.shared === 1);
    case "race":
      return ok(trials.lazy.builtMoreThanOnce > 0 && race.lazy.reports > 0 && race.lazy.exit > 0);
    case "once":
      return ok(
        trials.once.builtMoreThanOnce === 0 &&
          trials.once.maxBuilt === 1 &&
          race.once.reports === 0,
      );
    case "order":
      return ok(
        Object.values(order.alone).every((result) => result === "PASS") &&
          togetherRun("global").filter((test) => !test.pass).length ===
            order.together.global.failed &&
          order.shuffle.global.fail > 0,
      );
    case "injected":
      return ok(
        togetherRun("injected").every((test) => test.pass) &&
          order.shuffle.injected.fail === 0 &&
          lint.injectedcheckout === 0 &&
          lint.globalflags > 0,
      );
  }
}
