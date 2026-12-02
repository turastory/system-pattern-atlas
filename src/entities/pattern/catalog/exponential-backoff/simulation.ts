import { createRng } from "@/shared/sim/rng";
import {
  backoffDelayMs,
  CONFIG_NAMES,
  delayCurve,
  type BackoffPolicy,
  type Jitter,
} from "@/snippets/exponential-backoff/backoff";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: 8 clients each call the service, wait 400 ms after every call, and call again.
 *   Retries follow service-config.json: maxAttempts 5, initialBackoff 0.1s, backoffMultiplier 2,
 *   maxBackoff 0.5s, with gRPC's jitter.
 * - Event: the service is down from 1 s to 2.2 s and fails every attempt at once.
 * - Notice: each client's gaps grow 100, 200, 400, then stop at 500 ms, so attempts thin out
 *   during the outage. After 2.2 s each waiting client comes back at its next retry, up to
 *   about maxBackoff later.
 */

/**
 * Exponential backoff simulation: a fixed set of clients, each making one call at a time
 * (Brooker's "serial" clients, where backoff reduces load). A call retries a failed attempt
 * after backoffDelayMs from the TypeScript example until it succeeds or maxAttempts runs out;
 * either way the client waits `thinkTimeMs` and starts a new call.
 * Simplifications: time moves in 10 ms steps; an attempt takes 20 ms; while the service is down
 * every attempt fails. Clients start spread evenly over one think time. gRPC retry throttling
 * and the call deadline are not modeled.
 * Counts this model produces (attempts during an outage, waits after recovery) come from these
 * simplifications. Stage text may show them as "in this simulation", never as measurements.
 * `jitter: "none"` is a model-only view of the bare curve: gRPC has no setting that disables its
 * random(0.8, 1.2) factor, so a stage control for it must not be labeled as a gRPC option.
 */

export { CONFIG_NAMES, delayCurve };

export const STEP_MS = 10;
const ATTEMPT_MS = 20;

export interface SimulationParams {
  readonly policy: BackoffPolicy;
  readonly jitter: Jitter;
  readonly clients: number;
  /** Pause after each finished call before the next one. */
  readonly thinkTimeMs: number;
}

export type ClientPhase = "thinking" | "attempt" | "backoff";

export interface Client {
  readonly id: number;
  phase: ClientPhase;
  /** Attempts made in the current call (0 while thinking). */
  attempt: number;
  /** When the current phase ends. */
  phaseEndsAt: number;
  /** The wait chosen before the current retry, for drawing the curve. */
  lastDelayMs: number | null;
}

export interface AttemptRecord {
  readonly clientId: number;
  /** 1 for a call's first attempt. */
  readonly attempt: number;
  readonly at: number;
  readonly ok: boolean;
  /** The wait before this attempt, or null for a first attempt. */
  readonly delayBeforeMs: number | null;
}

export interface Counters {
  calls: number;
  succeeded: number;
  /** Calls that ran out of maxAttempts. */
  failed: number;
  attempts: number;
  attemptsWhileDown: number;
}

const RECENT_MS = 3000;

export class BackoffSimulation {
  now = 0;
  readonly clients: Client[];
  readonly recentAttempts: AttemptRecord[] = [];
  readonly counters: Counters = {
    calls: 0,
    succeeded: 0,
    failed: 0,
    attempts: 0,
    attemptsWhileDown: 0,
  };
  /** When the service last came back up. */
  recoveredAt: number | null = null;
  /**
   * For each client waiting out a backoff when the service came back, how long it still had to
   * wait before trying again. The longest is bounded by maxBackoff (times the jitter).
   */
  recoveryWaitsMs: number[] = [];
  private down = false;
  private readonly random: () => number;

  /** `keepMs` is how long attempts stay in `recentAttempts`; a story scene keeps its whole run. */
  constructor(
    readonly params: SimulationParams,
    seed = 1,
    private readonly keepMs = RECENT_MS,
  ) {
    this.random = createRng(seed);
    this.clients = Array.from({ length: params.clients }, (_, id) => ({
      id,
      phase: "thinking" as ClientPhase,
      attempt: 0,
      phaseEndsAt: Math.round((id * params.thinkTimeMs) / params.clients / STEP_MS) * STEP_MS,
      lastDelayMs: null,
    }));
  }

  /** The cap of every retry the policy allows, e.g. [100, 200, 400, 500]. */
  get curve(): number[] {
    return delayCurve(this.params.policy);
  }

  /** Clients currently waiting out a backoff. */
  get waiting(): number {
    return this.clients.filter((client) => client.phase === "backoff").length;
  }

  /** Moves the clock forward by `ms` in 10 ms steps; `down` says whether the service fails. */
  advance(ms: number, down = false): void {
    const end = this.now + ms;
    while (this.now + STEP_MS <= end) {
      this.now += STEP_MS;
      if (this.down && !down) {
        this.recoveredAt = this.now;
        this.recoveryWaitsMs = this.clients
          .filter((client) => client.phase === "backoff")
          .map((client) => client.phaseEndsAt - this.now);
      }
      this.down = down;
      for (const client of this.clients) {
        if (client.phaseEndsAt <= this.now) this.stepClient(client);
      }
    }
    while ((this.recentAttempts[0]?.at ?? Infinity) < this.now - this.keepMs) {
      this.recentAttempts.shift();
    }
  }

  /** Attempts the service received in the last `windowMs`. */
  attemptsInLast(windowMs: number): number {
    return this.recentAttempts.filter((a) => a.at > this.now - windowMs).length;
  }

  private stepClient(client: Client): void {
    switch (client.phase) {
      case "thinking":
        this.counters.calls += 1;
        client.attempt = 0;
        client.lastDelayMs = null;
        this.startAttempt(client);
        return;
      case "backoff":
        this.startAttempt(client);
        return;
      case "attempt":
        this.endAttempt(client);
    }
  }

  private startAttempt(client: Client): void {
    client.attempt += 1;
    client.phase = "attempt";
    client.phaseEndsAt = this.now + ATTEMPT_MS;
  }

  private endAttempt(client: Client): void {
    const ok = !this.down;
    this.counters.attempts += 1;
    if (!ok) this.counters.attemptsWhileDown += 1;
    this.recentAttempts.push({
      clientId: client.id,
      attempt: client.attempt,
      at: this.now,
      ok,
      delayBeforeMs: client.attempt > 1 ? client.lastDelayMs : null,
    });
    if (ok || client.attempt >= this.params.policy.maxAttempts) {
      if (ok) this.counters.succeeded += 1;
      else this.counters.failed += 1;
      client.phase = "thinking";
      client.attempt = 0;
      client.phaseEndsAt = this.now + this.params.thinkTimeMs;
      return;
    }
    const delay = backoffDelayMs(
      client.attempt,
      this.params.policy,
      this.params.jitter,
      this.random,
    );
    client.lastDelayMs = delay;
    client.phase = "backoff";
    client.phaseEndsAt = this.now + Math.max(STEP_MS, Math.round(delay / STEP_MS) * STEP_MS);
  }
}

/** The scenario the catalog thumbnail replays: the service is down from 1 s to 2.2 s. */
export const THUMBNAIL_SCENARIO = {
  params: {
    policy: { maxAttempts: 5, initialBackoffMs: 100, maxBackoffMs: 500, backoffMultiplier: 2 },
    jitter: "grpc",
    clients: 8,
    thinkTimeMs: 400,
  },
  periodMs: 5_000,
  /** Shown when motion is reduced: late in the outage, gaps at their longest. */
  stillAtMs: 2_000,
  downAt: (ms: number): boolean => ms >= 1000 && ms < 2200,
} as const satisfies {
  params: SimulationParams;
  periodMs: number;
  stillAtMs: number;
  downAt: (ms: number) => boolean;
};

/** Replays the thumbnail scenario from the start up to `ms`, in 50 ms steps. */
export function replayThumbnail(ms: number): BackoffSimulation {
  const simulation = new BackoffSimulation(THUMBNAIL_SCENARIO.params);
  const step = 50;
  while (simulation.now + step <= ms) {
    simulation.advance(step, THUMBNAIL_SCENARIO.downAt(simulation.now));
  }
  return simulation;
}
