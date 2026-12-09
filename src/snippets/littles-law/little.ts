/**
 * Little's law on a server: L = λW.
 *
 * - L: the time-average number of requests in the server (queue wait plus service). `Meter`
 *   keeps the area under the in-flight count, so L is an average over the window, not the gauge
 *   at one instant.
 * - λ: arrivals per second over the same window.
 * - W: mean seconds in the server of the requests that completed in the window.
 *
 * The three agree when the window starts and ends with few requests inside and the load is
 * steady. A request that is still inside when the window ends adds to L but not yet to W, so
 * when a queue keeps growing, λW depends on which requests' W is averaged and gives no settled L.
 *
 * `workers` sizes a pool with the same relation: rps x service is the mean number of busy
 * workers, and a target utilization below 1 leaves room for bursts. The Go version
 * (little.go) is what the recorded runs on this page call.
 */
export interface Window {
  readonly elapsedMs: number;
  readonly arrivals: number;
  readonly completed: number;
  /** Time-average number in the system. */
  readonly l: number;
  /** Arrivals per second. */
  readonly lambda: number;
  /** Mean seconds in the system of completed requests. */
  readonly w: number;
  /** Number in the system at the end of the window. */
  readonly inFlight: number;
}

export class Meter {
  private readonly start: number;
  private last: number;
  private inside = 0;
  private area = 0; // request-milliseconds
  private arrivals = 0;
  private completed = 0;
  private latencyMs = 0;

  /** `now` returns milliseconds: `performance.now` in production, a fake clock in tests. */
  constructor(private readonly now: () => number) {
    this.start = now();
    this.last = this.start;
  }

  private advance(t: number): void {
    this.area += this.inside * (t - this.last);
    this.last = t;
  }

  /** Counts an arrival and returns the function that counts its departure (once). */
  begin(): () => void {
    const arrived = this.now();
    this.advance(arrived);
    this.inside += 1;
    this.arrivals += 1;
    let done = false;
    return () => {
      if (done) return;
      done = true;
      const left = this.now();
      this.advance(left);
      this.inside -= 1;
      this.completed += 1;
      this.latencyMs += left - arrived;
    };
  }

  /** The in-flight gauge a scraper samples. */
  get inFlight(): number {
    return this.inside;
  }

  snapshot(): Window {
    const t = this.now();
    this.advance(t);
    const elapsedMs = t - this.start;
    const seconds = elapsedMs / 1000;
    return {
      elapsedMs,
      arrivals: this.arrivals,
      completed: this.completed,
      l: elapsedMs > 0 ? this.area / elapsedMs : 0,
      lambda: seconds > 0 ? this.arrivals / seconds : 0,
      w: this.completed > 0 ? this.latencyMs / this.completed / 1000 : 0,
      inFlight: this.inside,
    };
  }
}

/** λW: the estimate of L from the request rate and the mean latency. */
export const lambdaW = (window: Window): number => window.lambda * window.w;

/** |L - λW| / L. */
export const relativeError = (window: Window): number =>
  window.l === 0 ? 0 : Math.abs(window.l - lambdaW(window)) / window.l;

/**
 * Workers that carry `rps` requests per second, each holding one for `serviceMs`, busy at most
 * `utilization` of the time on average. Fewer than rps x service cannot keep up.
 */
export function workers(rps: number, serviceMs: number, utilization: number): number {
  if (!(utilization > 0 && utilization <= 1)) throw new RangeError("utilization must be in (0, 1]");
  const busy = (rps * serviceMs) / 1000;
  // Round before the ceiling so 300 x 0.02 / 0.75 is 8 and not 9 from float error.
  return Math.ceil(Math.round((busy / utilization) * 1e9) / 1e9);
}
