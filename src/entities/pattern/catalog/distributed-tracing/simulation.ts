import type { Span } from "@/snippets/distributed-tracing/trace";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: one checkout request enters gateway, which calls orders, which calls payments.
 * - Event: the spans appear as a waterfall in the order they start; payments' fraud.check runs
 *   long on this request.
 * - Notice: every parent bar is long, but only fraud.check is long on its own; it turns amber
 *   once the request ends.
 */

/**
 * One request through the three services of the recorded runs, as the spans a tracer would
 * export. Model rules:
 * - gateway does 2 ms of work, then calls orders; orders reserves stock for 3 ms, then calls
 *   payments; payments authorizes the card for 4 ms and, on a slow request, runs fraud.check for
 *   `fraudMs`. Each hop adds 0.5 ms on the way in and on the way out.
 * - Client spans are left out: each server span's parent is the caller's server span.
 * - When `isPropagated` is false, orders does not send traceparent to payments, so payments
 *   starts trace "t2" with its own root span.
 * - Producers and a batch consumer (`batchRun`) model the queue chapter.
 * Numbers this model produces are about the model, not about any real system.
 */

export interface SimulationParams {
  readonly isSlow: boolean;
  readonly isPropagated: boolean;
  readonly fraudMs: number;
}

const HOP_MS = 0.5;

export function simulate(params: SimulationParams): Span[] {
  const authEnd = 3 * HOP_MS + 3 + 4 + 2;
  const fraudEnd = authEnd + (params.isSlow ? params.fraudMs : 0);
  const paymentsEnd = fraudEnd + HOP_MS;
  const ordersEnd = paymentsEnd + HOP_MS;
  const gatewayEnd = ordersEnd + HOP_MS;
  const payTrace = params.isPropagated ? "t1" : "t2";
  const spans: Span[] = [
    {
      traceId: "t1",
      spanId: "gateway",
      service: "gateway",
      name: "GET /checkout",
      startMs: 0,
      endMs: gatewayEnd,
    },
    {
      traceId: "t1",
      spanId: "orders",
      parentId: "gateway",
      service: "orders",
      name: "GET /orders",
      startMs: 2 + HOP_MS,
      endMs: ordersEnd,
    },
    {
      traceId: "t1",
      spanId: "inventory",
      parentId: "orders",
      service: "orders",
      name: "inventory.reserve",
      startMs: 2 + HOP_MS,
      endMs: 5 + HOP_MS,
    },
    {
      traceId: payTrace,
      spanId: "payments",
      parentId: params.isPropagated ? "orders" : undefined,
      service: "payments",
      name: "GET /payments",
      startMs: 5 + 2 * HOP_MS,
      endMs: paymentsEnd,
    },
    {
      traceId: payTrace,
      spanId: "card",
      parentId: "payments",
      service: "payments",
      name: "card.authorize",
      startMs: 5 + 2 * HOP_MS,
      endMs: authEnd,
    },
  ];
  if (params.isSlow)
    spans.push({
      traceId: payTrace,
      spanId: "fraud",
      parentId: "payments",
      service: "payments",
      name: "fraud.check",
      startMs: authEnd,
      endMs: fraudEnd,
    });
  return spans;
}

/** When the request ends: the root span's end. */
export function endMs(spans: readonly Span[]): number {
  return Math.max(...spans.map((span) => span.endMs));
}

export const SLOW: SimulationParams = { isSlow: true, isPropagated: true, fraudMs: 300 };
export const BROKEN: SimulationParams = { ...SLOW, isPropagated: false };

export interface BatchParams {
  /** Producer requests, one receipt each. */
  readonly producers: number;
  /** When each producer publishes, ms apart. */
  readonly gapMs: number;
  /** When the consumer polls. */
  readonly pollAtMs: number;
}

/**
 * Producers publish one receipt each inside their own trace; one consumer span, the root of a
 * new trace, processes them all and links to every producer span.
 */
export function batchRun(params: BatchParams): Span[] {
  const producers: Span[] = Array.from({ length: params.producers }, (_, index) => ({
    traceId: `p${index + 1}`,
    spanId: `publish-${index + 1}`,
    parentId: `orders-${index + 1}`,
    service: "orders",
    name: "receipt publish",
    startMs: index * params.gapMs + 6,
    endMs: index * params.gapMs + 10,
  }));
  const parents: Span[] = producers.map((producer, index) => ({
    traceId: producer.traceId,
    spanId: `orders-${index + 1}`,
    service: "orders",
    name: "GET /orders",
    startMs: producer.startMs - 6,
    endMs: producer.endMs + 2,
  }));
  const consumer: Span = {
    traceId: "c1",
    spanId: "batch",
    service: "receipt-worker",
    name: "receipt process batch",
    startMs: params.pollAtMs,
    endMs: params.pollAtMs + 3 * params.producers,
    links: producers.map((producer) => producer.spanId),
  };
  return [...parents, ...producers, consumer];
}

export const BATCH: BatchParams = { producers: 3, gapMs: 20, pollAtMs: 70 };

export const THUMBNAIL_SCENARIO = {
  params: SLOW,
  /** Shown when motion is reduced: the end, with fraud.check marked. */
  stillAtMs: endMs(simulate(SLOW)),
} as const;
