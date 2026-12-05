import {
  PhiAccrualDetector,
  replay,
  TimeoutDetector,
  type FailureDetector,
  type PhiOptions,
} from "@/snippets/heartbeat/heartbeat";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the recorded crash on a quiet loopback.
 * - Start: the sender's heartbeats reach the monitor every 100 ms.
 * - Event: the sender is killed with SIGKILL; heartbeats stop.
 * - Notice: the silence grows until the 300 ms timeout, then the monitor marks the sender dead.
 */

/**
 * Every heartbeat scene replays a recorded trace (research/verify/heartbeat, copied to
 * evidence/verify/heartbeat/results.tsv): a UDP sender and a receiver in one container, the
 * sender killed or paused, and tc netem adding delay and loss on the noisy cases. The detectors
 * of the entry's TypeScript snippet run over the recorded receive times, the way Hayashibara et
 * al. replayed their recorded traces. Times are ms after the first signal (SIGKILL or SIGSTOP).
 */

export type CaseId = "quiet-kill" | "quiet-stop" | "noisy-50" | "noisy-100" | "noisy-200";

export interface RecordedCase {
  readonly case: string;
  readonly intervalMs: number;
  /** The tc netem setting on lo, or "-" for none. */
  readonly netem: string;
  readonly signals: readonly { readonly signal: string; readonly atMs: number }[];
  /** Receive times of the heartbeats, ascending. */
  readonly arrivals: readonly number[];
}

export interface RecordedData {
  readonly date: string;
  readonly image: string;
  readonly go: string;
  readonly kernel: string;
  readonly cases: readonly RecordedCase[];
}

export function caseOf(data: RecordedData, id: CaseId): RecordedCase {
  const found = data.cases.find((item) => item.case === id);
  if (!found) throw new Error(`no recorded case ${id}`);
  return found;
}

/** The timeout of the crash and pause scenes: three intervals of 100 ms. */
export const FIXED_TIMEOUT_MS = 300;
/** Timeouts of the trade-off grid, as multiples of the heartbeat interval. */
export const MULTIPLIERS = [2, 3, 5, 8] as const;
export const NOISY_CASES = ["noisy-50", "noisy-100", "noisy-200"] as const;
/** The φ detector of the last scene. */
export const PHI: PhiOptions = { threshold: 8, windowSize: 100, minStdDeviationMs: 10 };

export interface DetectorRun {
  /** Gaps the detector suspected while the sender lived. */
  readonly suspicions: number;
  /** When the detector first suspects after the last heartbeat. */
  readonly suspectedAt: number;
  readonly lastArrival: number;
}

/** Replays a crash case (every recorded heartbeat, then silence) through `detector`. */
export function crashRun(rc: RecordedCase, detector: FailureDetector): DetectorRun {
  const { suspicions, suspectedAt } = replay(rc.arrivals, detector);
  if (suspectedAt === null) throw new Error(`${rc.case}: never suspected`);
  return { suspicions, suspectedAt, lastArrival: rc.arrivals.at(-1) ?? 0 };
}

export const timeoutRun = (rc: RecordedCase, timeoutMs: number): DetectorRun =>
  crashRun(rc, new TimeoutDetector(timeoutMs));

export const phiRun = (rc: RecordedCase, options: PhiOptions = PHI): DetectorRun =>
  crashRun(rc, new PhiAccrualDetector(options));

export interface PauseRun {
  readonly suspectedAt: number;
  /** SIGCONT sent. */
  readonly continuedAt: number;
  /** First heartbeat received after the pause. */
  readonly resumedAt: number;
}

/** The SIGSTOP case: the heartbeats before the pause, the suspicion, and the first one after. */
export function pauseRun(rc: RecordedCase, timeoutMs = FIXED_TIMEOUT_MS): PauseRun {
  const before = rc.arrivals.filter((at) => at <= 0);
  const { suspectedAt } = replay(before, new TimeoutDetector(timeoutMs));
  const continuedAt = rc.signals.find((item) => item.signal === "SIGCONT")?.atMs;
  const resumedAt = rc.arrivals.find((at) => at > 0);
  if (suspectedAt === null || continuedAt === undefined || resumedAt === undefined)
    throw new Error(`${rc.case} is not a pause`);
  return { suspectedAt, continuedAt, resumedAt };
}

export interface GridCell {
  readonly intervalMs: number;
  readonly multiplier: number;
  readonly timeoutMs: number;
  readonly suspicions: number;
  readonly suspectedAt: number;
}

/** Every noisy case under every timeout multiplier, row by row. */
export function tradeoffGrid(data: RecordedData): GridCell[] {
  return NOISY_CASES.flatMap((id) => {
    const rc = caseOf(data, id);
    return MULTIPLIERS.map((multiplier) => {
      const timeoutMs = multiplier * rc.intervalMs;
      const run = timeoutRun(rc, timeoutMs);
      return {
        intervalMs: rc.intervalMs,
        multiplier,
        timeoutMs,
        suspicions: run.suspicions,
        suspectedAt: run.suspectedAt,
      };
    });
  });
}

/** φ at each of `times` (ms after the case's last heartbeat), with every heartbeat seen. */
export function phiCurve(rc: RecordedCase, times: readonly number[]): number[] {
  const detector = new PhiAccrualDetector(PHI);
  rc.arrivals.forEach((at) => detector.heartbeat(at));
  const last = rc.arrivals.at(-1) ?? 0;
  return times.map((t) => detector.phi(last + t));
}

/* ---------- Scenes ---------- */

export type SceneId = "crash" | "tradeoff" | "pause" | "phi";
export const SCENE_IDS: readonly SceneId[] = ["crash", "tradeoff", "pause", "phi"];

export type Outcome = "marked-dead" | "faster-more-mistakes" | "alive-marked-dead" | "adapted";

/** How each scene ends, as its chapter tells it, checked against the recorded runs. */
export function outcomeOf(data: RecordedData, scene: SceneId): Outcome {
  switch (scene) {
    case "crash":
      return "marked-dead";
    case "tradeoff": {
      const grid = tradeoffGrid(data);
      const shortest = grid.filter((cell) => cell.multiplier === MULTIPLIERS[0]);
      const longest = grid.filter((cell) => cell.multiplier === MULTIPLIERS.at(-1));
      return shortest.every((cell) => cell.suspicions > 0) &&
        longest.every((cell) => cell.suspicions === 0)
        ? "faster-more-mistakes"
        : "marked-dead";
    }
    case "pause": {
      const run = pauseRun(caseOf(data, "quiet-stop"));
      return run.suspectedAt < run.resumedAt ? "alive-marked-dead" : "marked-dead";
    }
    case "phi": {
      const quiet = phiRun(caseOf(data, "quiet-kill"));
      const noisy = phiRun(caseOf(data, "noisy-100"));
      return quiet.suspicions === 0 &&
        noisy.suspicions === 0 &&
        quiet.suspectedAt < noisy.suspectedAt
        ? "adapted"
        : "marked-dead";
    }
  }
}

/** The card loops the quiet crash at this pace. */
export const THUMBNAIL_SCENARIO = {
  case: "quiet-kill",
  from: -600,
  to: 500,
  slow: 3,
  hold: 1_400,
} as const satisfies { case: CaseId; from: number; to: number; slow: number; hold: number };
