/**
 * A reliable, ordered stream over a link that loses packets: the abstraction TCP gives on top of
 * IP, cut down to a stop-and-wait model. Every message is sent until its acknowledgement comes
 * back; each timeout doubles the wait before the next copy, and after `maxRetransmits` copies the
 * stream gives up. The receiver drops copies it already has, so the application sees each
 * message once and in order. What the abstraction cannot hide is time: a lost packet costs a
 * timeout, and a link that loses everything breaks the stream.
 *
 * This is a model, not TCP: no window, no fast retransmit, no congestion control.
 * Joel Spolsky, "The Law of Leaky Abstractions" (2002):
 * https://www.joelonsoftware.com/2002/11/11/the-law-of-leaky-abstractions/
 */

export interface LinkConfig {
  /** Share of packets lost, data and acknowledgements alike. */
  readonly lossRate: number;
  readonly oneWayMs: number;
  /** Wait before the first retransmission; doubles after each timeout up to maxRtoMs. */
  readonly rtoMs: number;
  readonly maxRtoMs: number;
  readonly maxRetransmits: number;
}

/** One copy of a message on the wire. */
export interface Transmission {
  readonly startMs: number;
  readonly dataArrived: boolean;
  /** Undefined when the data was lost and no acknowledgement was sent. */
  readonly ackArrived?: boolean;
}

export interface MessageResult {
  readonly seq: number;
  readonly transmissions: readonly Transmission[];
  /** From the first send to the acknowledgement; undefined if the stream gave up. */
  readonly latencyMs?: number;
}

export interface StreamResult {
  readonly messages: readonly MessageResult[];
  /** Sequence numbers in the order the application received them. */
  readonly received: readonly number[];
  readonly duplicatesDropped: number;
  readonly brokenAtSeq?: number;
}

/** Sends `count` messages one after another; `rng` decides which packets are lost. */
export function sendStream(link: LinkConfig, count: number, rng: () => number): StreamResult {
  const messages: MessageResult[] = [];
  const received: number[] = [];
  let duplicatesDropped = 0;
  for (let seq = 0; seq < count; seq += 1) {
    const transmissions: Transmission[] = [];
    let elapsed = 0;
    let rto = link.rtoMs;
    let latencyMs: number | undefined;
    for (let copy = 0; copy <= link.maxRetransmits; copy += 1) {
      const dataArrived = rng() >= link.lossRate;
      if (!dataArrived) {
        transmissions.push({ startMs: elapsed, dataArrived });
      } else {
        if (received.at(-1) === seq) duplicatesDropped += 1;
        else received.push(seq);
        const ackArrived = rng() >= link.lossRate;
        transmissions.push({ startMs: elapsed, dataArrived, ackArrived });
        if (ackArrived) {
          latencyMs = elapsed + 2 * link.oneWayMs;
          break;
        }
      }
      elapsed += rto;
      rto = Math.min(rto * 2, link.maxRtoMs);
    }
    messages.push({ seq, transmissions, latencyMs });
    if (latencyMs === undefined) return { messages, received, duplicatesDropped, brokenAtSeq: seq };
  }
  return { messages, received, duplicatesDropped };
}

export interface StreamReport {
  readonly sent: number;
  readonly acknowledged: number;
  readonly inOrder: boolean;
  readonly retransmissions: number;
  readonly duplicatesDropped: number;
  readonly broken: boolean;
  readonly p50Ms: number;
  readonly p99Ms: number;
  readonly maxMs: number;
}

/** Nearest-rank percentile (0 for none). */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.max(0, Math.min(Math.ceil(p * sorted.length) - 1, sorted.length - 1))]!;
}

export function report(result: StreamResult): StreamReport {
  const latencies = result.messages.flatMap((m) =>
    m.latencyMs === undefined ? [] : [m.latencyMs],
  );
  return {
    sent: result.messages.length,
    acknowledged: latencies.length,
    inOrder: result.received.every((seq, i) => seq === i),
    retransmissions: result.messages.reduce((sum, m) => sum + m.transmissions.length - 1, 0),
    duplicatesDropped: result.duplicatesDropped,
    broken: result.brokenAtSeq !== undefined,
    p50Ms: percentile(latencies, 0.5),
    p99Ms: percentile(latencies, 0.99),
    maxMs: percentile(latencies, 1),
  };
}
