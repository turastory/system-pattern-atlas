import type { COPY } from "@/entities/pattern/catalog/gray-failure/copy";
import {
  GRAY_FROM_MS,
  GRAY_HOST,
  outAt,
  totalsAt,
  type Trace,
} from "@/entities/pattern/catalog/gray-failure/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the story scenes and the card thumbnail. */

type Copy = (typeof COPY)["ko" | "en"];

/** The scene's settings in one line: balancer, health check, outlier detection. */
export function headerText(trace: Trace, copy: Copy): string {
  const { params } = trace;
  const parts: string[] = [copy.header[params.lbPolicy], copy.header[params.healthCheck]];
  if (params.consecutive5xx !== null) parts.push(copy.header.outlier(params.consecutive5xx));
  return parts.join(", ");
}

/** The step in progress, for the caption under the stage. */
export function captionText(trace: Trace, now: number, copy: Copy): string {
  const out = outAt(trace, GRAY_HOST, now);
  if (out === "unhealthy") return copy.caption.unhealthy;
  if (out === "ejected") return copy.caption.ejected;
  if (now < GRAY_FROM_MS) return copy.caption.healthy;
  if (trace.params.healthCheck === "deep") {
    const failures = trace.probes.filter(
      (probe) => probe.host === GRAY_HOST && probe.at <= now && !probe.ok,
    ).length;
    return copy.caption.grayDeep(failures);
  }
  return copy.caption.gray;
}

/** What the finished run shows. */
export function outcomeOf(trace: Trace, endMs: number, copy: Copy): { text: string; tone: Tone } {
  const { failed } = totalsAt(trace, endMs);
  return outAt(trace, GRAY_HOST, endMs) === null
    ? { text: copy.outcome.stays(failed), tone: "fail" }
    : { text: copy.outcome.removed(failed), tone: "on" };
}
