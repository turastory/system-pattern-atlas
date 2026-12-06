/**
 * Continuous delivery as recorded runs (research/verify/continuous-delivery, copied to
 * recordedRuns.ts). Local runs on one machine: every container shares a colima VM (4 vCPUs) on a
 * 14-core host. A script drives a pipeline in a golang:1.26 container over a small Go service:
 * build (go build -trimpath), unit tests, an integration test that starts the built binary,
 * promote to stage (snippets/continuous-delivery promote.go) behind nginx, smoke test, promote to
 * prod and smoke test again. A run stops at the first failed stage.
 * - cd/lead-r<i>: one change through the pipeline, five times.
 * - cd/batch1: changes c1..c10 one per release. c7 registers /healthz a second time, so
 *   http.ServeMux panics at startup; the unit tests pass and the integration test fails.
 * - cd/batch10: the same ten changes in one release; git bisect run finds c7.
 * - cd/build-once, cd/rebuild-*: the digests of one build promoted, and of rebuilds per stage.
 * - cd/flaky-*: 20 changes with an integration test that sleeps 50 ms or polls for readiness; the
 *   service waits a random 0 to 60 ms before listening, a race set up on purpose.
 *
 * Thumbnail scenario (stage.ts THUMB_RUNS, the cd/batch1 run):
 * - Changes c1..c10 pass the stages one after another and land in prod.
 * - c7 stops red at the integration test; its revert goes through, then c8..c10.
 * - The viewer should notice one bad change stops alone while the rest keep flowing.
 */
import { RECORDED } from "@/entities/pattern/catalog/continuous-delivery/recordedRuns";
import type { summarize } from "@/snippets/continuous-delivery/delivery";
import { type PipelineRun, type StageName } from "@/snippets/continuous-delivery/delivery";

export type SceneId = "batch" | "pipeline" | "small" | "artifact" | "flaky";

function rowsOf(run: string, node?: string) {
  return RECORDED.rows.filter(
    (row) => row.run === run && (node === undefined || row.node === node),
  );
}

/** The value of `metric` in `run` (on `node` when given). */
export function recorded(run: string, metric: string, node?: string): string {
  const found = rowsOf(run, node).find((row) => row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${node ?? ""} ${metric}`);
  return found.value;
}

export interface RecordedRun extends PipelineRun {
  readonly label: string;
  readonly sha: string;
  readonly isOk: boolean;
  /** Commit to deployed in prod, or null when the run failed. */
  readonly leadMs: number | null;
}

/** One pipeline run of `run`, recorded under the node `label`. */
export function pipelineRun(run: string, label: string): RecordedRun {
  const rows = rowsOf(run, label);
  const summary = rows.find((row) => row.metric === "run");
  if (!summary) throw new Error(`no run row ${run} ${label}`);
  const [changes = "", sha = "", outcome = "", lead = ""] = summary.value.split("|");
  const stages = rows
    .filter((row) => row.metric.startsWith("stage_"))
    .map((row) => {
      const [state = "", ms = "0"] = row.value.split(":");
      return {
        stage: row.metric.replace("stage_", "") as StageName,
        startMs: row.tMs,
        endMs: row.tMs + Number(ms),
        isOk: state === "ok",
      };
    });
  return {
    label,
    changes: changes.split(","),
    sha,
    isOk: outcome === "ok",
    leadMs: lead === "none" ? null : Number(lead),
    commitMs: summary.tMs,
    stages,
  };
}

/** Labels of a case's pipeline runs, in the order they ran. */
function labelsOf(run: string): string[] {
  return rowsOf(run)
    .filter((row) => row.metric === "run")
    .map((row) => row.node);
}

export { STAGES } from "@/snippets/continuous-delivery/delivery";

export const LEAD = [1, 2, 3, 4, 5].map((i) => pipelineRun(`cd/lead-r${i}`, "pipeline"));

/** cd/batch1: eleven runs, c7 failed and its revert in between. */
export const BATCH1 = labelsOf("cd/batch1").map((label) => pipelineRun("cd/batch1", label));

const bisectTested = recorded("cd/batch10", "tested", "bisect")
  .split(",")
  .map((item) => {
    const [change = "", verdict = ""] = item.split(":");
    return { change, isGood: verdict === "good" };
  });

export const BATCH10 = {
  release: pipelineRun("cd/batch10", "release"),
  fix: pipelineRun("cd/batch10", labelsOf("cd/batch10")[1]!),
  bisect: {
    tested: bisectTested,
    steps: Number(recorded("cd/batch10", "steps", "bisect")),
    culprit: recorded("cd/batch10", "culprit", "bisect"),
    startMs: rowsOf("cd/batch10", "bisect").find((row) => row.metric === "bisect_ms")!.tMs,
    ms: Number(recorded("cd/batch10", "bisect_ms", "bisect")),
  },
  /** Every good change: from its commit to the deploy that shipped it. */
  leadMs: Number(recorded("cd/batch10", "lead_time_ms", "summary")),
  heldBack: Number(recorded("cd/batch10", "held_back", "summary")),
};
export const BATCH1_HELD_BACK = Number(recorded("cd/batch1", "held_back", "summary"));
export const BATCH1_CULPRIT = recorded("cd/batch1", "culprit");

/** The summaries run.mjs wrote with delivery.ts summarize. */
export const RECORDED_SUMMARY = {
  batch1: JSON.parse(recorded("cd/batch1", "summary", "summary")) as ReturnType<typeof summarize>,
  batch10: JSON.parse(recorded("cd/batch10", "summary", "summary")) as ReturnType<typeof summarize>,
};

export interface DigestRow {
  readonly run: "build-once" | "rebuild-same" | "rebuild-stamp" | "rebuild-path";
  readonly build: string | null;
  readonly stage: string;
  readonly prod: string;
}

const digest = (run: DigestRow["run"], node: string) => recorded(`cd/${run}`, "digest", node);
const rebuilt = (run: DigestRow["run"]): DigestRow => ({
  run,
  build: null,
  stage: digest(run, "stage"),
  prod: digest(run, "prod"),
});
export const ARTIFACT = {
  /** Build once and promote, then rebuilds per stage: same inputs, a build stamp, another path. */
  rows: [
    {
      run: "build-once",
      build: digest("build-once", "build"),
      stage: digest("build-once", "stage"),
      prod: digest("build-once", "prod"),
    },
    rebuilt("rebuild-same"),
    rebuilt("rebuild-stamp"),
    rebuilt("rebuild-path"),
  ] as const satisfies readonly DigestRow[],
  /** What Promote did with a rebuilt binary and the digest the build stage recorded. */
  promoteRebuilt: recorded("cd/rebuild-stamp", "promote", "prod"),
  promoteNote: rowsOf("cd/rebuild-stamp", "prod").find((row) => row.metric === "promote")!.note,
};

export interface FlakyCase {
  readonly wait: "sleep" | "poll";
  readonly runs: readonly RecordedRun[];
  /** Attempts per change, f1..f20. */
  readonly attempts: readonly number[];
  readonly wallMs: number;
}

function flaky(wait: "sleep" | "poll"): FlakyCase {
  const run = `cd/flaky-${wait}`;
  const changes = rowsOf(run).filter((row) => row.metric === "attempts");
  return {
    wait,
    runs: labelsOf(run).map((label) => pipelineRun(run, label)),
    attempts: changes.map((row) => Number(row.value)),
    wallMs: Number(recorded(run, "wall_ms", "summary")),
  };
}

export const FLAKY = [flaky("sleep"), flaky("poll")] as const;

export const HOST_CORES = Number(recorded("cd/env", "cores"));
export const VM_CPUS = Number(recorded("cd/env", "docker_vm").split(" ")[0]);
export const PARAMS = recorded("cd/env", "params");
export const ACTIONLINT = {
  result: recorded("cd/actionlint", "result"),
  version: recorded("cd/actionlint", "version"),
  sha256: recorded("cd/actionlint", "snippet_sha256"),
};

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 6_000, holdMs: 2_400 } as const;

export const THUMBNAIL_SCENARIO = {
  /** Each run of cd/batch1 gets this long on the card. */
  slotMs: 650,
  holdMs: 1_600,
  get playMs() {
    return this.slotMs * 11;
  },
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, every good change in prod and c7 stopped. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
