import type { Fate, SceneRequest } from "@/entities/pattern/catalog/synchronous-chain/simulation";
import { SERVICE } from "@/entities/pattern/catalog/synchronous-chain/simulation";

/** One service's work in a drawn request, as shares (0 to 1) of the scene's play time. */
export interface Segment {
  /** Chain: service i. Fan-out: 0 entry, 1.. branches. Async: 0 entry, 1 broker, 2.. consumers. */
  readonly node: number;
  readonly start: number;
  readonly end: number;
  readonly fate: Fate;
}

export interface Timeline {
  readonly segments: readonly Segment[];
  /** When the client gets its answer. */
  readonly answerAt: number;
  /** Nodes drawn. */
  readonly nodes: number;
}

const fateOf = (ok: boolean, ms: number): Fate =>
  !ok ? "fail" : ms > SERVICE.baseMs + SERVICE.jitterMs ? "slow" : "ok";
/** Drawn length of a hop: a slow call holds three times as long. */
const weight = (fate: Fate) => (fate === "slow" ? 3 : 1);

/** Lays a scene's request out in time; durations are drawn by fate, not to scale. */
export function timeline(req: SceneRequest): Timeline {
  const raw: { node: number; start: number; end: number; fate: Fate }[] = [];
  let answer = 0;
  let total = 0;
  const fates = req.hops.map((h) => fateOf(h.ok, h.ms));
  if (req.shape === "fanout") {
    const entry = weight(fates[0]!);
    raw.push({ node: 0, start: 0, end: entry, fate: fates[0]! });
    fates.slice(1).forEach((fate, i) => {
      raw.push({ node: i + 1, start: entry, end: entry + weight(fate), fate });
    });
    total = Math.max(...raw.map((s) => s.end));
    answer = total;
  } else if (req.shape === "async") {
    let t = 0;
    let node = 0;
    fates.forEach((fate, i) => {
      raw.push({ node, start: t, end: t + weight(fate), fate });
      t += weight(fate);
      if (i === 1) answer = t;
      if (fate === "fail")
        t += 1; // the retry delay before the same step runs again
      else node++;
    });
    total = t;
  } else {
    let t = 0;
    for (const [node, fate] of fates.entries()) {
      raw.push({ node, start: t, end: t + weight(fate), fate });
      t += weight(fate);
      if (fate === "fail") break; // later hops never run
    }
    total = t;
    answer = t;
  }
  const nodes = req.shape === "async" ? req.k + 1 : req.k;
  return {
    segments: raw.map((s) => ({ ...s, start: s.start / total, end: s.end / total })),
    answerAt: answer / total,
    nodes,
  };
}

export type NodeState = "idle" | "busy" | Fate;

/** A node's state at play share `p`: its latest segment that has started decides. */
export function nodeState(t: Timeline, node: number, p: number): NodeState {
  const started = t.segments.filter((s) => s.node === node && s.start <= p);
  const last = started.at(-1);
  if (!last) return "idle";
  return p < last.end ? "busy" : last.fate;
}

/** "99.164%" style: a share as a percentage with two decimals. */
export const percent = (share: number): string => `${(share * 100).toFixed(2)}%`;
export const twoDecimals = (value: number): string => value.toFixed(2);
