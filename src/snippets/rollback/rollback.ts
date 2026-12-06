/**
 * Which way to undo a bad release, fastest first, and when going back does not help. The order
 * follows the recorded rollback runs on this page (k3s, 200 req/s): turning a flag off, moving
 * traffic back to a version that is still running, and redeploying the previous version.
 * Each one assumes the previous version can still run and read the data; when it cannot, the
 * way out is a new release (roll forward).
 */
export type Undo = "flag-off" | "switch-traffic" | "redeploy-previous" | "roll-forward";

export interface Situation {
  /** The bad change sits behind a flag that can be turned off. */
  readonly behindFlag: boolean;
  /** The previous version is still running and only the traffic moved (blue-green). */
  readonly previousRunning: boolean;
  /** The previous artifact (image) can still be pulled or is on the nodes. */
  readonly previousArtifactKept: boolean;
  /** Statuses or formats the bad release wrote that are now in the data. */
  readonly writtenByCurrent: readonly string[];
  /** Statuses or formats the previous version can read. */
  readonly readByPrevious: readonly string[];
  /** The bad release ran a migration the previous version cannot run against. */
  readonly forwardOnlyMigration: boolean;
}

/** Formats in the data that the previous version would fail on. */
export function unreadable(s: Situation): readonly string[] {
  return s.writtenByCurrent.filter((format) => !s.readByPrevious.includes(format));
}

export function chooseUndo(s: Situation): { readonly undo: Undo; readonly reason: string } {
  if (s.behindFlag) return { undo: "flag-off", reason: "no deploy; the old code path still runs" };
  if (s.forwardOnlyMigration)
    return { undo: "roll-forward", reason: "the previous version cannot run on this schema" };
  const missing = unreadable(s);
  if (missing.length > 0)
    return {
      undo: "roll-forward",
      reason: `the previous version cannot read ${missing.join(", ")}`,
    };
  if (s.previousRunning) return { undo: "switch-traffic", reason: "only the route changes" };
  if (s.previousArtifactKept)
    return { undo: "redeploy-previous", reason: "as slow as a deploy, but no build" };
  return { undo: "roll-forward", reason: "the previous artifact is gone and must be rebuilt" };
}

/**
 * Release history that keeps the last `keep` previous artifacts, the way a Kubernetes
 * Deployment keeps `revisionHistoryLimit` old ReplicaSets (10 by default). Once an artifact
 * drops out, there is nothing left to roll back to.
 */
export function remember(history: readonly string[], release: string, keep = 10): string[] {
  return [...history, release].slice(-(keep + 1));
}

/** The release to go back to, or undefined when only the current one is left. */
export function previous(history: readonly string[]): string | undefined {
  return history.length >= 2 ? history[history.length - 2] : undefined;
}
