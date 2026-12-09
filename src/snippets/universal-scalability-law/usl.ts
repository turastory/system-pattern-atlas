/**
 * Neil Gunther's Universal Scalability Law, fitted to measured throughput:
 *
 *   C(N) = N / (1 + alpha (N - 1) + beta N (N - 1))
 *
 * C(N) is throughput at concurrency N relative to N = 1. alpha is contention (waiting in line for
 * something shared); beta is coherency (keeping shared data consistent, a cost that grows with
 * every pair of workers). Gunther's hardware form names them sigma and kappa. With beta = 0 this
 * is Amdahl's law and C(N) levels off below 1 / alpha; with beta > 0 throughput peaks at
 * N = sqrt((1 - alpha) / beta) and falls after it.
 *
 * fitUsl is ordinary least squares on N / C(N) - 1 = alpha (N - 1) + beta N (N - 1), with the
 * N = 1 measurement as the baseline. Gunther fits the rational form by nonlinear regression and
 * also estimates X(1); this linear fit is simpler, so check its error before trusting a peak.
 */
export interface Usl {
  readonly alpha: number;
  readonly beta: number;
}

export interface Measurement {
  readonly n: number;
  /** Operations per second at concurrency n. */
  readonly throughput: number;
}

export const capacity = (n: number, { alpha, beta }: Usl): number =>
  n / (1 + alpha * (n - 1) + beta * n * (n - 1));

/** Concurrency with the highest throughput; Infinity when beta is 0 (it only levels off). */
export const peak = ({ alpha, beta }: Usl): number =>
  beta > 0 ? Math.sqrt((1 - alpha) / beta) : Infinity;

function baseline(points: readonly Measurement[]): number {
  const one = points.find((p) => p.n === 1 && p.throughput > 0);
  if (!one) throw new Error("usl: need a measurement at n = 1");
  return one.throughput;
}

/** alpha and beta by least squares, both kept at zero or above. */
export function fitUsl(points: readonly Measurement[]): Usl {
  const one = baseline(points);
  let s11 = 0;
  let s12 = 0;
  let s22 = 0;
  let s1y = 0;
  let s2y = 0;
  for (const { n, throughput } of points) {
    if (n <= 1) continue;
    const x1 = n - 1;
    const x2 = n * (n - 1);
    const y = n / (throughput / one) - 1;
    s11 += x1 * x1;
    s12 += x1 * x2;
    s22 += x2 * x2;
    s1y += x1 * y;
    s2y += x2 * y;
  }
  if (s11 === 0) return { alpha: 0, beta: 0 };
  const det = s11 * s22 - s12 * s12;
  const alpha = det === 0 ? 0 : (s1y * s22 - s2y * s12) / det;
  const beta = det === 0 ? 0 : (s2y * s11 - s1y * s12) / det;
  // No coherency term: fit contention alone.
  if (det === 0 || beta < 0) return { alpha: Math.max(0, s1y / s11), beta: 0 };
  if (alpha < 0) return { alpha: 0, beta: Math.max(0, s2y / s22) };
  return { alpha, beta };
}

/** Contention alone (beta = 0): Amdahl's law. */
export function fitAmdahl(points: readonly Measurement[]): Usl {
  const one = baseline(points);
  let s11 = 0;
  let s1y = 0;
  for (const { n, throughput } of points) {
    if (n <= 1) continue;
    s11 += (n - 1) ** 2;
    s1y += (n - 1) * (n / (throughput / one) - 1);
  }
  return { alpha: s11 === 0 ? 0 : Math.max(0, s1y / s11), beta: 0 };
}

/** Mean of |model - measured| / measured over the points, in percent. */
export function meanAbsPercentError(model: Usl, points: readonly Measurement[]): number {
  const one = baseline(points);
  const total = points.reduce(
    (sum, p) => sum + Math.abs(one * capacity(p.n, model) - p.throughput) / p.throughput,
    0,
  );
  return (100 * total) / points.length;
}
