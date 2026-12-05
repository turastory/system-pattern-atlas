/**
 * What the kubelet does with the three probes of one container (Kubernetes 1.34), as a pure
 * state machine fed with probe results.
 *
 * - startupProbe: while it has not succeeded once, liveness and readiness are not run. After
 *   failureThreshold failures in a row the container is restarted.
 * - livenessProbe: after failureThreshold failures in a row the container is restarted.
 * - readinessProbe: after failureThreshold failures in a row the container is not ready and the
 *   EndpointSlice controller takes the Pod out of its Services; after successThreshold successes
 *   in a row it is ready again. It never restarts the container.
 * - A probe that gets no answer within timeoutSeconds is a failure. HTTP 200 to 399 is a success.
 * - A restarted container starts over: not started, not ready, counters cleared.
 *
 * Defaults: periodSeconds 10, timeoutSeconds 1, successThreshold 1 (must be 1 for liveness and
 * startup), failureThreshold 3. https://kubernetes.io/docs/concepts/workloads/pods/probes/
 * The entry's scenes replay probes recorded on k3s v1.34.2 through this model
 * (research/verify/liveness-readiness).
 */

export type ProbeKind = "startup" | "liveness" | "readiness";

export interface ProbeSpec {
  readonly failureThreshold?: number;
  readonly successThreshold?: number;
}

export type Decision = "none" | "started" | "ready" | "not-ready" | "restart";

/** An HTTP probe result: a status code, or null when no answer came within timeoutSeconds. */
export const passed = (status: number | null): boolean =>
  status !== null && status >= 200 && status < 400;

export class ContainerProbes {
  private started: boolean;
  private ready = false;
  private failures: Record<ProbeKind, number> = { startup: 0, liveness: 0, readiness: 0 };
  private successes: Record<ProbeKind, number> = { startup: 0, liveness: 0, readiness: 0 };

  constructor(readonly probes: Partial<Record<ProbeKind, ProbeSpec>>) {
    this.started = probes.startup === undefined;
  }

  isStarted(): boolean {
    return this.started;
  }

  isReady(): boolean {
    return this.ready;
  }

  /** Which probe the kubelet runs on an endpoint shared by startup and liveness. */
  runs(kind: ProbeKind): boolean {
    const spec = this.probes[kind];
    if (spec === undefined) return false;
    return kind === "startup" ? !this.started : this.started;
  }

  /** Feeds one result of `kind`; returns what the kubelet does about it. */
  record(kind: ProbeKind, status: number | null): Decision {
    const spec = this.probes[kind];
    if (spec === undefined || !this.runs(kind)) return "none";
    const failureThreshold = spec.failureThreshold ?? 3;
    const successThreshold = kind === "readiness" ? (spec.successThreshold ?? 1) : 1;
    if (passed(status)) {
      this.failures[kind] = 0;
      this.successes[kind] += 1;
      if (kind === "startup") {
        this.started = true;
        return "started";
      }
      if (kind === "readiness" && !this.ready && this.successes[kind] >= successThreshold) {
        this.ready = true;
        return "ready";
      }
      return "none";
    }
    this.successes[kind] = 0;
    this.failures[kind] += 1;
    if (this.failures[kind] < failureThreshold) return "none";
    if (kind === "readiness") {
      if (!this.ready) return "none";
      this.ready = false;
      return "not-ready";
    }
    this.restart();
    return "restart";
  }

  private restart(): void {
    this.started = this.probes.startup === undefined;
    this.ready = false;
    this.failures = { startup: 0, liveness: 0, readiness: 0 };
    this.successes = { startup: 0, liveness: 0, readiness: 0 };
  }
}

/** The longest a container may take to start before its startup probe restarts it. */
export const startupBudgetSeconds = (failureThreshold: number, periodSeconds: number) =>
  failureThreshold * periodSeconds;
