/**
 * How much throughput more instances buy, by Neil Gunther's Universal Scalability Law:
 *
 *   C(N) = N / (1 + alpha (N - 1) + beta N (N - 1))
 *
 * C(N) is throughput with N instances relative to one instance. alpha is contention, the share
 * of work that waits in line for something shared (a lock, one database). beta is coherency, the
 * cost of instances keeping each other's data consistent. With beta = 0 this is Amdahl's law and
 * C(N) never passes 1 / alpha; with beta > 0 throughput peaks at N = sqrt((1 - alpha) / beta)
 * and then falls.
 *
 * `fitUsl` estimates alpha and beta from measured throughput by least squares on
 * N / C(N) - 1 = alpha (N - 1) + beta N (N - 1), keeping both at zero or above. The recorded
 * horizontal-scaling runs on this page fit their measurements with this file.
 */
export interface Usl {
  readonly alpha: number;
  readonly beta: number;
}

export interface Measurement {
  readonly instances: number;
  /** Requests per second with that many instances. */
  readonly throughput: number;
}

/** Relative capacity C(N). */
export function relativeCapacity(n: number, { alpha, beta }: Usl): number {
  return n / (1 + alpha * (n - 1) + beta * n * (n - 1));
}

/** Instances at which throughput peaks, or Infinity when beta is 0 (it only levels off). */
export function peakInstances({ alpha, beta }: Usl): number {
  return beta > 0 ? Math.sqrt((1 - alpha) / beta) : Infinity;
}

/** Fit alpha and beta to measurements that include one instance. */
export function fitUsl(measurements: readonly Measurement[]): Usl {
  const one = measurements.find((m) => m.instances === 1);
  if (!one) throw new Error("fitUsl needs a measurement with one instance");
  const points = measurements
    .filter((m) => m.instances > 1)
    .map((m) => {
      const n = m.instances;
      const c = m.throughput / one.throughput;
      return { x1: n - 1, x2: n * (n - 1), y: n / c - 1 };
    });
  if (points.length === 0) return { alpha: 0, beta: 0 };
  const sum = (f: (p: (typeof points)[number]) => number) => points.reduce((s, p) => s + f(p), 0);
  const s11 = sum((p) => p.x1 * p.x1);
  const s12 = sum((p) => p.x1 * p.x2);
  const s22 = sum((p) => p.x2 * p.x2);
  const s1y = sum((p) => p.x1 * p.y);
  const s2y = sum((p) => p.x2 * p.y);
  const det = s11 * s22 - s12 * s12;
  let alpha = det === 0 ? 0 : (s1y * s22 - s2y * s12) / det;
  let beta = det === 0 ? 0 : (s2y * s11 - s1y * s12) / det;
  // A negative coefficient has no meaning here: drop it and fit the other one alone.
  if (beta < 0 || det === 0) {
    beta = 0;
    alpha = Math.max(0, s1y / s11);
  } else if (alpha < 0) {
    alpha = 0;
    beta = Math.max(0, s2y / s22);
  }
  return { alpha, beta };
}

/**
 * The fewest instances whose modelled throughput reaches `target`, or null when the model never
 * gets there (the shared part caps it first).
 */
export function instancesFor(
  target: number,
  oneInstance: number,
  model: Usl,
  max = 1_000,
): number | null {
  for (let n = 1; n <= max; n++) {
    if (oneInstance * relativeCapacity(n, model) >= target) return n;
    if (n > peakInstances(model)) return null;
  }
  return null;
}
