/*
 * The scenes replay the recorded runs (recordedRuns.ts) of the three-process model in
 * site/src/snippets/flp-impossibility. Runs that show single configurations are rebuilt here
 * with the TypeScript copy of the model (consensus.ts), which explores the same graph as the Go
 * model; consensus.test.ts checks that. Nothing here is random.
 *
 * Thumbnail scenario (THUMBNAIL): three processes holding 0, 1 and 1 hand messages around as the
 * recorded scheduler picks them. The round counter climbs, every process keeps showing "?" for
 * its decision, and the label under them keeps saying both 0 and 1 are still possible. The
 * viewer should notice that nothing crashed and nothing broke, yet nobody decides.
 */
import { RECORDED } from "@/entities/pattern/catalog/flp-impossibility/recordedRuns";
import {
  apply,
  enabled,
  initial,
  type Config,
  type Event,
  type Protocol,
  type Value,
} from "@/snippets/flp-impossibility/consensus";

export const THUMBNAIL = { periodMs: 7_200, stillAtMs: 6_800 } as const;

export type SceneId = "timely" | "valence" | "adversary" | "explore" | "coin" | "gst";

export const INPUTS: readonly Value[] = RECORDED.inputs;

/** The rule the adversary scene and the exploration use. */
export const COORDINATOR: Protocol = { rule: "coordinator", maxRound: 100 };

/** Configurations along a list of events, the start included. */
export function replay(pr: Protocol, start: Config, events: readonly Event[]): Config[] {
  const out = [start];
  let c = start;
  for (const e of events) {
    c = apply(pr, c, e);
    out.push(c);
  }
  return out;
}

/** The recorded scheduler's first 18 steps (3 rounds), from the inputs 0, 1, 1. */
export function adversaryFrames(): { readonly events: Event[]; readonly configs: Config[] } {
  const events: Event[] = RECORDED.keepBivalent.first.map(([proc, from]) => ({
    kind: "step",
    proc,
    from,
  }));
  return { events, configs: replay(COORDINATOR, initial(INPUTS), events) };
}

/** A run where every process waits for every other (no crash): the first enabled step each time. */
export function timelyFrames(): { readonly events: Event[]; readonly configs: Config[] } {
  const pr: Protocol = { rule: "coordinator", maxRound: 1, timely: true };
  const events: Event[] = [];
  let c = initial(INPUTS);
  for (;;) {
    const next = enabled(pr, c)[0];
    if (!next) break;
    events.push(next);
    c = apply(pr, c, next);
  }
  return { events, configs: replay(pr, initial(INPUTS), events) };
}

/** Senders in a step's bit set, in process order. */
export function senders(from: number): number[] {
  return [0, 1, 2].filter((j) => (from & (1 << j)) !== 0);
}

/** Index of the frame shown at `share` (0 to 1) of a run with `steps` steps. */
export function frameAt(share: number, steps: number): number {
  return Math.max(0, Math.min(steps, Math.floor(share * (steps + 1))));
}

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  switch (scene) {
    case "timely": {
      const last = timelyFrames().configs.at(-1);
      return ok(last !== undefined && last.procs.every((p) => p.decided === 1));
    }
    case "valence": {
      const v: number[] = RECORDED.initialValence.map(([, x]) => x);
      return ok(v.filter((x) => x === 3).length === 4 && v.includes(1) && v.includes(2));
    }
    case "adversary": {
      const last = adversaryFrames().configs.at(-1);
      return ok(
        last !== undefined &&
          last.procs.every((p) => p.decided === 3 && !p.crashed) &&
          RECORDED.keepBivalent.crashes === 0,
      );
    }
    case "explore":
      return ok(
        RECORDED.explore.every(
          (row) => row.longestUndecided === 6 * row.rounds && row.undecidedEnds > 0,
        ),
      );
    case "coin":
      return ok(RECORDED.coin.undecided === 0 && RECORDED.keepSplit.decided === false);
    case "gst":
      return ok(
        RECORDED.afterGst.coordinatorCrash.undecidedEnds === 0 &&
          RECORDED.afterGst.keepCrash.undecidedEnds > 0 &&
          RECORDED.timelyP2Crashed.keep.rootValence === 0,
      );
  }
}
