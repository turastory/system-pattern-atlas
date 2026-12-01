import {
  HOPS,
  NETWORK_MS,
  type Call,
  type DeadlineSimulation,
} from "@/entities/pattern/catalog/deadline-propagation/simulation";
import type { Tone } from "@/shared/sim/palette";
import type { TimeMark, TimeSpan } from "@/shared/sim/timeline";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** The client has given up on this request (its reply, if any, comes too late). */
export function gaveUp(call: Call, now: number): boolean {
  return call.abandoned || now >= call.clientDeadline;
}

/** One hop's workers and queue: a tone per busy worker (`fail` when the client gave up). */
export interface HopView {
  readonly workers: readonly Tone[];
  readonly wasting: number;
  readonly queued: number;
  /** Queued requests whose client already gave up. */
  readonly queuedStale: number;
}

export function hopView(sim: DeadlineSimulation, hop: number): HopView {
  const workers = sim.working[hop]!.map((call): Tone => (gaveUp(call, sim.now) ? "fail" : "on"));
  const queue = sim.queues[hop]!;
  return {
    workers,
    wasting: workers.filter((tone) => tone === "fail").length,
    queued: queue.length,
    queuedStale: queue.filter((call) => gaveUp(call, sim.now)).length,
  };
}

/**
 * A request on a wire. Forward lanes are numbered by the hop they lead to (0: client to A);
 * back lanes by the hop they leave from towards the client (2: C to B, 0: A to client).
 */
export interface PacketView {
  readonly key: number;
  readonly lane: number;
  readonly back: boolean;
  readonly t: number;
  readonly stale: boolean;
}

export function packets(sim: DeadlineSimulation): PacketView[] {
  return sim.moving.map((call) => {
    const stale = gaveUp(call, sim.now);
    if (call.stage === "returning") {
      const elapsed = Math.max(0, sim.now - (call.endsAt - NETWORK_MS * HOPS.length));
      const leg = Math.min(HOPS.length - 1, Math.floor(elapsed / NETWORK_MS));
      return {
        key: call.id,
        lane: HOPS.length - 1 - leg,
        back: true,
        t: (elapsed - leg * NETWORK_MS) / NETWORK_MS,
        stale,
      };
    }
    return {
      key: call.id,
      lane: call.hop,
      back: false,
      t: Math.min(1, Math.max(0, 1 - (call.endsAt - sim.now) / NETWORK_MS)),
      stale,
    };
  });
}

/* ---------- Following one request through the chain ---------- */

export type HopOutcome = "done" | "dropped" | "cancelled" | "spent" | "rejected";

/** What one hop did with a traced request, on the true clock. */
export interface HopTrace {
  arrivedAt: number | null;
  startedAt: number | null;
  endedAt: number | null;
  outcome: HopOutcome | null;
  /** The header value it arrived with. */
  header: string | null;
  /** Its deadline at this hop, converted to the true clock (C's clock may be skewed). */
  deadlineAt: number | null;
}

export interface Trace {
  readonly call: Call;
  readonly hops: [HopTrace, HopTrace, HopTrace];
  /** When the reply reached the client, in time or late. */
  repliedAt: number | null;
  /** When the request left the chain (reply, drop, cancel); null while it is still in it. */
  finishedAt: number | null;
}

const emptyHop = (): HopTrace => ({
  arrivedAt: null,
  startedAt: null,
  endedAt: null,
  outcome: null,
  header: null,
  deadlineAt: null,
});

/** One request in every `SAMPLE_EVERY` is traced. */
const SAMPLE_EVERY = 10;
/** A finished trace stays on the stage this long before the newest one replaces it. */
const HOLD_MS = 1200;
/** Steps 3 and 4 light this long after a hop dropped or stopped a request. */
export const RECENT_MS = 500;

/**
 * Watches the simulation after every tick: follows sampled requests through the hops for the
 * timeline, and notes when a hop last dropped or stopped work. Create it with the simulation.
 */
export class Tracer {
  private readonly traces: Trace[] = [];
  private shown: Trace | null = null;
  private newestId = 0;
  private dropped = 0;
  private cancelled = 0;
  lastDropAt = -Infinity;
  lastCancelAt = -Infinity;

  observe(sim: DeadlineSimulation): void {
    const now = sim.now;
    const dropped = sim.hopCounters.reduce((sum, hop) => sum + hop.dropped, 0);
    const cancelled = sim.hopCounters.reduce((sum, hop) => sum + hop.cancelled, 0);
    if (dropped > this.dropped) this.lastDropAt = now;
    if (cancelled > this.cancelled) this.lastCancelAt = now;
    this.dropped = dropped;
    this.cancelled = cancelled;

    const present = new Set<number>();
    for (const call of sim.calls) {
      present.add(call.id);
      if (call.id % SAMPLE_EVERY === 1 && call.id > this.newestId) {
        this.newestId = call.id;
        this.traces.push({
          call,
          hops: [emptyHop(), emptyHop(), emptyHop()],
          repliedAt: null,
          finishedAt: null,
        });
      }
    }
    for (const trace of this.traces) {
      if (trace.finishedAt !== null) continue;
      if (present.has(trace.call.id)) this.see(trace, sim);
      else this.leave(trace, sim);
    }
    // Keep the shown trace and the newest few.
    while (this.traces.length > 12) {
      const old = this.traces.findIndex((trace) => trace !== this.shown);
      this.traces.splice(old, 1);
    }
  }

  private see(trace: Trace, sim: DeadlineSimulation): void {
    const { call } = trace;
    const now = sim.now;
    const hop = trace.hops[call.hop]!;
    if (call.stage === "transit") {
      if (call.hop > 0) finish(trace.hops[call.hop - 1]!, call.endsAt - NETWORK_MS, "done");
      return;
    }
    if (call.stage === "returning") {
      finish(trace.hops[HOPS.length - 1]!, call.endsAt - NETWORK_MS * HOPS.length, "done");
      return;
    }
    if (hop.arrivedAt === null) {
      hop.arrivedAt = now;
      hop.header = call.header;
      if (call.deadline) hop.deadlineAt = call.deadline.at - (sim.localNow(call.hop) - now);
    }
    if (call.stage === "working" && hop.startedAt === null) hop.startedAt = now;
  }

  private leave(trace: Trace, sim: DeadlineSimulation): void {
    const { call } = trace;
    const now = sim.now;
    trace.finishedAt = now;
    if (call.stage === "returning") {
      finish(trace.hops[HOPS.length - 1]!, call.endsAt - NETWORK_MS * HOPS.length, "done");
      trace.repliedAt = call.endsAt;
      return;
    }
    const hop = trace.hops[call.hop]!;
    if (call.stage === "working") {
      // Finished its work but had no time left to call the next hop, or stopped mid-work.
      finish(hop, Math.min(now, call.endsAt), call.endsAt <= now ? "spent" : "cancelled");
      return;
    }
    if (hop.arrivedAt === null) {
      hop.arrivedAt = now;
      hop.header = call.header;
      if (call.deadline) hop.deadlineAt = call.deadline.at - (sim.localNow(call.hop) - now);
    }
    const expired = call.deadline?.expired(sim.localNow(call.hop)) ?? false;
    finish(hop, now, expired ? "dropped" : "rejected");
  }

  /**
   * The trace on the stage: the current one until it has left the chain and been shown for
   * HOLD_MS, then the newest sampled request.
   */
  featured(now: number): Trace | null {
    const current = this.shown;
    if (current && (current.finishedAt === null || now - current.finishedAt < HOLD_MS)) {
      return current;
    }
    this.shown = this.traces.at(-1) ?? null;
    return this.shown;
  }
}

function finish(hop: HopTrace, at: number, outcome: HopOutcome): void {
  if (hop.outcome !== null) return;
  hop.arrivedAt ??= at;
  hop.endedAt = at;
  hop.outcome = outcome;
}

/** One timeline row: the client's wait, or one hop's queue wait and work. */
export interface Row {
  readonly spans: TimeSpan[];
  readonly marks: TimeMark[];
  /** The work ran on after the client gave up. */
  readonly wasted: boolean;
}

/** The client's row: waiting until the reply or until it gives up at its timeout. */
export function clientRow(
  trace: Trace,
  now: number,
): Row & { readonly result: "ok" | "timeout" | null } {
  const { call } = trace;
  const sent = call.sentAt;
  const timeout = call.clientDeadline - sent;
  const inTime = trace.repliedAt !== null && trace.repliedAt < call.clientDeadline;
  const end = inTime ? trace.repliedAt! : Math.min(now, call.clientDeadline);
  const marks: TimeMark[] = [];
  if (inTime) marks.push({ at: trace.repliedAt! - sent, shape: "dot" });
  else if (now >= call.clientDeadline) marks.push({ at: timeout, shape: "cut", tone: "fail" });
  return {
    spans: [{ from: 0, to: end - sent, style: "thin" }],
    marks,
    wasted: false,
    result: inTime ? "ok" : now >= call.clientDeadline ? "timeout" : null,
  };
}

/**
 * A hop's row: a thin line while queued, a bar while working. Work after the client gave up is
 * red (wasted). A dropped or stopped request ends with a cut; the hop's deadline is a due tick.
 */
export function hopRow(trace: Trace, hop: number, now: number): Row | null {
  const h = trace.hops[hop]!;
  if (h.arrivedAt === null) return null;
  const sent = trace.call.sentAt;
  const giveUp = trace.call.clientDeadline;
  const rel = (at: number) => at - sent;
  const end = h.endedAt ?? now;
  const spans: TimeSpan[] = [];
  const queueEnd = h.startedAt ?? end;
  if (queueEnd > h.arrivedAt)
    spans.push({ from: rel(h.arrivedAt), to: rel(queueEnd), style: "thin" });
  let wasted = false;
  if (h.startedAt !== null) {
    const split = Math.min(Math.max(giveUp, h.startedAt), end);
    if (split > h.startedAt) spans.push({ from: rel(h.startedAt), to: rel(split) });
    if (end > split) {
      spans.push({ from: rel(split), to: rel(end), tone: "fail" });
      wasted = true;
    }
  }
  const marks: TimeMark[] = [];
  if (h.deadlineAt !== null) marks.push({ at: rel(h.deadlineAt), shape: "due", tone: "probe" });
  if (h.outcome === "dropped" || h.outcome === "cancelled" || h.outcome === "spent") {
    marks.push({ at: rel(end), shape: "cut", tone: "block" });
  }
  if (spans.length === 0) spans.push({ from: rel(h.arrivedAt), to: rel(end), style: "thin" });
  return { spans, marks, wasted };
}

/** Axis ticks for a time axis that runs to `maxMs`: at most seven, at a round step. */
export function axisTicks(maxMs: number, most = 7): number[] {
  const step = [50, 100, 200, 250, 500, 1000].find((value) => maxMs / value <= most - 1) ?? 1000;
  return Array.from({ length: Math.floor(maxMs / step) + 1 }, (_, index) => index * step);
}
