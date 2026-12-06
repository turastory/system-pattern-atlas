// Values copied from the recorded local runs in evidence/verify/trace-sampling/results.tsv
// (research/verify/trace-sampling/run.sh, 2026-12-06): the distributed-tracing lab's three Go
// services (OpenTelemetry Go SDK v1.48.0) in golang:1.26 containers and an OpenTelemetry Collector
// contrib 0.166.0, all on one machine (colima VM with 4 vCPUs). verifiedRun.test.ts checks every
// value against that file.

export type ScenarioName = "keepall" | "head10" | "head1" | "mixed" | "tail5" | "tail30";

export interface ScenarioRow {
  readonly name: ScenarioName;
  readonly spans: number;
  readonly bytes: number;
  readonly requestTraces: number;
  readonly complete: number;
  readonly partial: number;
  readonly orphanSpans: number;
  readonly keptError: number;
  readonly keptSlow: number;
  /** Peak Go heap of the collector, sampled every 500 ms. */
  readonly peakHeapMiB: number;
  readonly peakRssMiB: number;
}

export const RUN = {
  date: "2026-12-06",
  goImage: "golang:1.26",
  otelGo: "v1.48.0",
  collectorImage: "otel/opentelemetry-collector-contrib:0.166.0",
  /** The same 4,000 requests at 200/s in every scenario (seed 1). */
  load: { requests: 4000, error: 40, slow: 83 },
  scenarios: [
    {
      name: "keepall",
      spans: 28083,
      bytes: 7857341,
      requestTraces: 4000,
      complete: 4000,
      partial: 0,
      orphanSpans: 0,
      keptError: 40,
      keptSlow: 83,
      peakHeapMiB: 44.9,
      peakRssMiB: 209.7,
    },
    {
      name: "head10",
      spans: 2911,
      bytes: 831484,
      requestTraces: 414,
      complete: 414,
      partial: 0,
      orphanSpans: 0,
      keptError: 4,
      keptSlow: 13,
      peakHeapMiB: 37.7,
      peakRssMiB: 200.3,
    },
    {
      name: "head1",
      spans: 220,
      bytes: 69940,
      requestTraces: 31,
      complete: 31,
      partial: 0,
      orphanSpans: 0,
      keptError: 0,
      keptSlow: 3,
      peakHeapMiB: 37.7,
      peakRssMiB: 198.7,
    },
    {
      name: "mixed",
      spans: 20823,
      bytes: 5881733,
      requestTraces: 4000,
      complete: 370,
      partial: 3630,
      orphanSpans: 3630,
      keptError: 40,
      keptSlow: 83,
      peakHeapMiB: 44.4,
      peakRssMiB: 209.3,
    },
    {
      name: "tail5",
      spans: 1217,
      bytes: 421970,
      requestTraces: 162,
      complete: 162,
      partial: 0,
      orphanSpans: 0,
      keptError: 40,
      keptSlow: 83,
      peakHeapMiB: 54,
      peakRssMiB: 220.9,
    },
    {
      name: "tail30",
      spans: 1154,
      bytes: 400127,
      requestTraces: 153,
      complete: 153,
      partial: 0,
      orphanSpans: 0,
      keptError: 40,
      keptSlow: 83,
      peakHeapMiB: 57.6,
      peakRssMiB: 221.4,
    },
  ] satisfies readonly ScenarioRow[],
  /** From the collector's own metrics after the tail5 run (metrics-tail5.txt). */
  tail5Policies: { errors: 40, slow: 83, baseline: 39, sampled: 162, droppedTooEarly: 0 },
} as const;

export function scenario(name: ScenarioName): ScenarioRow {
  return RUN.scenarios.find((row) => row.name === name)!;
}

/** Percent with one decimal at most, e.g. 0.04333 to "4.3". */
export function percent(share: number): string {
  return String(Math.round(share * 1000) / 10);
}
