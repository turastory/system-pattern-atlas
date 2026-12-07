/**
 * Graceful shutdown as recorded runs (research/verify/graceful-shutdown, copied to
 * recordedRuns.ts). Local runs on one machine: k3s v1.34.2 in one container of a colima VM on
 * the host. Deployment web, 3 replicas of gsapp (snippets/graceful-shutdown Run) behind a
 * ClusterIP Service; the load runs on the node and deletes one Pod (the victim) at 3 s.
 * - gs/exit, gs/drain (and gs/drain-2..5), gs/prestop: 150 POST/s of 300 ms, a new connection
 *   each; what the victim does at SIGTERM and whether a preStop sleep comes first.
 * - gs/ka-exit, gs/ka-drain: the same load over keep-alive connections, preStop 5 s.
 * - gs/long-cut, gs/long-kill, gs/long-ok: 20 POST/s of 6 s, preStop 2 s; the Shutdown timeout
 *   and terminationGracePeriodSeconds decide who ends the requests.
 *
 * Thumbnail scenario (stage.ts THUMB, the gs/prestop victim):
 * - Three Pods take requests; one is deleted and stops getting new ones.
 * - It finishes the requests it has: its count of requests in progress falls to 0.
 * - Only then does SIGTERM come and the Pod leave; the viewer should notice "0 failed".
 */
import { RECORDED } from "@/entities/pattern/catalog/graceful-shutdown/recordedRuns";

export type SceneId = "exit" | "drain" | "prestop" | "keepalive" | "grace";

/** The value of `metric` in `run`. */
export function recorded(run: string, metric: string): string {
  const found = RECORDED.rows.find((row) => row.run === run && row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found.value;
}
const num = (run: string, metric: string) => Number(recorded(run, metric));
/** A time row, undefined when the run never reached that moment. */
const maybe = (run: string, metric: string) => {
  const value = recorded(run, metric);
  return value === "" ? undefined : Number(value);
};
const list = (run: string, metric: string) => {
  const value = recorded(run, metric);
  return value === "" ? [] : value.split(",").map(Number);
};
/** "reset:18,refused:2" as a record. */
const kinds = (run: string): Record<string, number> =>
  Object.fromEntries(
    recorded(run, "error_kinds")
      .split(",")
      .filter(Boolean)
      .map((pair) => {
        const [kind = "", n = "0"] = pair.split(":");
        return [kind, Number(n)];
      }),
  );

/** Every bucket series is per 500 ms from the start of the load. */
export const BUCKET_MS = 500;

export interface ShutdownRun {
  readonly run: string;
  readonly requests: number;
  readonly errors: number;
  readonly errorKinds: Record<string, number>;
  /** When the victim was deleted, ms from the start of the load. */
  readonly deleteMs: number;
  /** The rest are ms from the delete. */
  readonly sigtermMs: number;
  /** The victim's own exit line; undefined when it was killed before writing one. */
  readonly exitMs?: number;
  readonly exitLine: string;
  readonly goneMs: number;
  readonly unreadyMs: number;
  readonly inFlightAtSigterm: number;
  /** Requests the victim answered that were sent after the delete. */
  readonly afterDelete: number;
  readonly lastSentMs?: number;
  /** Answers from the victim that carried Connection: close. */
  readonly closeAnswers: number;
  readonly others: readonly number[];
  readonly victim: readonly number[];
  readonly failed: readonly number[];
  readonly timedOut: readonly number[];
  /** Requests the victim was answering at the end of each 500 ms. */
  readonly inFlight: readonly number[];
}

export function shutdownRun(run: string): ShutdownRun {
  return {
    run,
    requests: num(run, "requests"),
    errors: num(run, "errors"),
    errorKinds: kinds(run),
    deleteMs: num(run, "delete_ms"),
    sigtermMs: num(run, "sigterm_ms"),
    exitMs: maybe(run, "exit_ms"),
    exitLine: recorded(run, "exit"),
    goneMs: num(run, "gone_ms"),
    unreadyMs: num(run, "victim_unready_ms"),
    inFlightAtSigterm: num(run, "in_flight_at_sigterm"),
    afterDelete: num(run, "victim_answered_after_delete"),
    lastSentMs: maybe(run, "victim_last_sent_ms"),
    closeAnswers: num(run, "victim_close"),
    others: list(run, "bucket_others"),
    victim: list(run, "bucket_victim"),
    failed: list(run, "bucket_errors"),
    timedOut: list(run, "bucket_timeouts"),
    inFlight: list(run, "bucket_victim_in_flight"),
  };
}

export const EXIT = shutdownRun("gs/exit");
export const DRAIN = shutdownRun("gs/drain");
export const DRAIN_REPEATS = [2, 3, 4, 5].map((n) => shutdownRun(`gs/drain-${n}`));
export const PRESTOP = shutdownRun("gs/prestop");
export const KA_EXIT = shutdownRun("gs/ka-exit");
export const KA_DRAIN = shutdownRun("gs/ka-drain");
export const LONG = {
  cut: shutdownRun("gs/long-cut"),
  kill: shutdownRun("gs/long-kill"),
  ok: shutdownRun("gs/long-ok"),
} as const;

/** The victim's states from the watcher, "ms ready=... phase=... state=..." from the delete. */
export function victimStates(run: string): readonly string[] {
  return recorded(run, "victim_states").split(" | ");
}

/** When the victim's container had stopped (exit or SIGKILL), ms from the delete. */
export function stoppedMs(run: string): number {
  const found = victimStates(run).find((state) => state.includes("state=terminated"));
  if (!found) throw new Error(`${run}: the victim never stopped`);
  return Number(found.split(" ")[0]);
}

/** The exit code the watcher saw when the victim's container stopped. */
export function exitCode(run: string): number {
  const found = victimStates(run).find((state) => state.includes("state=terminated"));
  return Number(found?.split("/").at(-1));
}

/** The budget check from shutdownBudget in snippets/graceful-shutdown/shutdown.ts. */
export function budget(run: string): { readonly needed: number; readonly fits: boolean } {
  const [, needed = "0", fits = "false"] =
    /needed=(-?\d+) spare=-?\d+ fits=(true|false)/.exec(recorded(run, "budget")) ?? [];
  return { needed: Number(needed), fits: fits === "true" };
}

export const HOST_CORES = num("gs/env", "cores");
export const VM_CPUS = Number(recorded("gs/env", "docker_vm").split(" ")[0]);
export const K8S_VERSION = RECORDED.images[0]!.version;

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 6_000, holdMs: 2_400 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_800,
  holdMs: 1_600,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: after the drain, the victim gone and nothing failed. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
