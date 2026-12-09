/*
 * The scenes replay the recorded runs (recordedRuns.ts): a constructed library and its consumers,
 * a seeded population model, Go map iteration order and two GODEBUG builds. Nothing here is
 * random; marks appear in the order they are drawn.
 *
 * Thumbnail scenario (THUMBNAIL): five behaviour rows, each read by two consumers. The release
 * changes the rows one by one; every change keeps the contract, yet in each row the consumer that
 * read past the contract turns red while the other stays. The viewer should notice that half the
 * consumers break although the contract held.
 */
import {
  CHANGES,
  CONSUMERS,
  RECORDED,
  type Broken,
  type Change,
} from "@/entities/pattern/catalog/hyrums-law/recordedRuns";
import { expectedDepended, logSpaced } from "@/snippets/hyrums-law/implicit";

export type SceneId = "contract" | "release" | "population" | "random" | "godebug";

export const THUMBNAIL = { periodMs: 7_000, stillAtMs: 6_000 } as const;

/** The break a change alone caused, if any, for the consumer `name`. */
export function breakOf(change: Change, name: string): Broken | undefined {
  return RECORDED.variants[change].find((b) => b.name === name);
}

/** Consumers that 1.4.1 broke in at least one run. */
export function brokenByRelease(): readonly string[] {
  return RECORDED.variants["1.4.1"].map((b) => b.name);
}

/** The population model's prediction, recomputed with the site snippet. */
export function predicted(users: number): { readonly mean: number; readonly sd: number } {
  const { behaviours, high, low } = RECORDED.population;
  return expectedDepended(logSpaced(behaviours, high, low), users);
}

/** Index of the row a change sits on, and how far through the loop it lands in `release`. */
export function changeAt(change: Change): number {
  return 0.15 + CHANGES.indexOf(change) * 0.12;
}

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  switch (scene) {
    case "contract":
      return ok(RECORDED.variants["1.4.0"].length === 0);
    case "release": {
      const broken = new Set(brokenByRelease());
      return ok(
        CONSUMERS.every((c) => broken.has(c.name) === c.fragile) &&
          CHANGES.every(
            (change) =>
              RECORDED.variants[change].length === 1 &&
              RECORDED.variants[change][0]?.name ===
                CONSUMERS.find((c) => c.fragile && c.relies === change)?.name,
          ),
      );
    }
    case "population": {
      const rows = RECORDED.population.rows;
      return ok(
        rows.every((row) => Math.abs(row.depended - predicted(row.users).mean) <= 3 * row.sd) &&
          rows.every((row, i) => i === 0 || row.depended >= (rows[i - 1]?.depended ?? 0)) &&
          rows.at(-1)?.depended === RECORDED.population.behaviours,
      );
    }
    case "random": {
      const { kitchen, gift, ceramic, loops } = RECORDED.mapOrder;
      const tag = breakOf("tag-order", "primary-tag");
      return ok(
        kitchen + gift + ceramic === loops &&
          gift > 0 &&
          ceramic > 0 &&
          tag !== undefined &&
          tag.failed > 0 &&
          tag.failed < tag.runs,
      );
    }
    case "godebug": {
      const g = RECORDED.godebug;
      const recovered: readonly string[] = [g.default.recovered, g.panicnil.recovered];
      return ok(recovered[0] !== recovered[1] && recovered[1] === "<nil>");
    }
  }
}
