/**
 * Fixed-size and scaled-size speedup.
 *
 * Amdahl's law fixes the problem: s is the serial share of the time on one processor, and n
 * processors give 1 / (s + (1 - s) / n). Gustafson's scaled speedup grows the problem with the
 * processors: sPrime is the serial share measured on the n-processor run, one processor would need
 * sPrime + (1 - sPrime) n times as long, and the scaled speedup is n + (1 - n) sPrime.
 *
 * The two describe the same job when each serial share is measured on its own run;
 * fixedSizeFraction converts one into the other.
 */
export const amdahlSpeedup = (s: number, n: number): number => 1 / (s + (1 - s) / n);

export const scaledSpeedup = (sPrime: number, n: number): number => n + (1 - n) * sPrime;

/** The serial share the scaled job has on one processor. */
export const fixedSizeFraction = (sPrime: number, n: number): number =>
  sPrime / (sPrime + (1 - sPrime) * n);

/** One measured fork-join run: whole wall time and the part only one worker can do. */
export interface Run {
  readonly workers: number;
  readonly wallMs: number;
  readonly serialMs: number;
}

export const serialFraction = (run: Run): number => run.serialMs / run.wallMs;

/** How many times faster `run` is than `base`. */
export const speedup = (base: Run, run: Run): number => base.wallMs / run.wallMs;
