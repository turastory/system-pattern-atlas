import type { ClientRun, RunResult } from "@/entities/pattern/catalog/retry-after/simulation";
import type { TimeBin } from "@/shared/sim/bins";
import type { TimeMark, TimeSpan } from "@/shared/sim/timeline";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** One client's row up to `now`: waits as dashed spans, attempts as dots (amber when rejected). */
export function clientRow(
  client: ClientRun,
  now: number,
): {
  spans: TimeSpan[];
  marks: TimeMark[];
  waitLabels: { from: number; to: number; text: string }[];
} {
  const spans: TimeSpan[] = [];
  const marks: TimeMark[] = [];
  const waitLabels: { from: number; to: number; text: string }[] = [];
  for (const attempt of client.attempts) {
    if (attempt.at > now) break;
    marks.push({ at: attempt.at, shape: "dot", tone: attempt.status === 200 ? "on" : "block" });
    if (!attempt.next) continue;
    const to = Math.min(now, attempt.next.at);
    if (to > attempt.at) {
      spans.push({
        from: attempt.at,
        to,
        style: "dashed",
        tone: attempt.next.from === "retry-after" ? "on" : "block",
      });
    }
    if (attempt.next.from === "retry-after" && attempt.retryAfter !== undefined) {
      waitLabels.push({
        from: attempt.at,
        to: attempt.next.at,
        text: `Retry-After: ${attempt.retryAfter}`,
      });
    }
  }
  return { spans, marks, waitLabels };
}

/** Rejections and the time of the 200, as seen at `now`. */
export function clientTally(client: ClientRun, now: number): { rejected: number; okAt?: number } {
  const seen = client.attempts.filter((a) => a.at <= now);
  const ok = seen.find((a) => a.status === 200);
  return {
    rejected: seen.filter((a) => a.status !== 200).length,
    ...(ok ? { okAt: ok.at } : {}),
  };
}

/** Attempts per `binMs` up to `now`: passed in grey, rejected in amber on top. */
export function attemptBins(result: RunResult, now: number, binMs: number): TimeBin[] {
  const bins: { passed: number; rejected: number }[] = [];
  for (const attempt of result.attempts) {
    if (attempt.at > now) continue;
    const index = Math.floor(attempt.at / binMs);
    while (bins.length <= index) bins.push({ passed: 0, rejected: 0 });
    const bin = bins[index];
    if (!bin) continue;
    if (attempt.status === 200) bin.passed += 1;
    else bin.rejected += 1;
  }
  return bins.map((bin) => ({
    segments: [
      { value: bin.passed, tone: "on" as const },
      { value: bin.rejected, tone: "block" as const },
    ],
  }));
}

/** Rejections so far, and how many clients got through. */
export function runTally(result: RunResult, now: number): { rejected: number; through: number } {
  const seen = result.attempts.filter((a) => a.at <= now);
  return {
    rejected: seen.filter((a) => a.status !== 200).length,
    through: seen.filter((a) => a.status === 200).length,
  };
}

/** Seconds with one decimal, e.g. 3.75 s as "3.75s" and 6190 ms as "6.19s". */
export function seconds(ms: number): string {
  return `${Number((ms / 1000).toFixed(2))}s`;
}
