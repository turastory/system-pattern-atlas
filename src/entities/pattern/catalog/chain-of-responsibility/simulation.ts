/*
 * The scenes replay the recorded runs (recordedRuns.ts) and run the page's TypeScript chain
 * (snippets/chain-of-responsibility/chain.ts) on the same workload to pick which handler stops
 * each drawn request. Nothing here is random.
 *
 * Thumbnail scenario (THUMBNAIL): requests enter a chain of four handlers (auth, limit, routes,
 * notFound) one after another. Requests without a token stop at auth in red; the one with a
 * token passes auth and limit and stops at routes in blue. The viewer should notice that each
 * request stops at the first handler that answers it.
 */
import {
  RECORDED,
  WORKLOAD,
} from "@/entities/pattern/catalog/chain-of-responsibility/recordedRuns";
import {
  auth,
  notFound,
  rateLimit,
  routes,
  runChain,
  type Named,
} from "@/snippets/chain-of-responsibility/chain";

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "direct" | "chain" | "order" | "falloff" | "cost" | "caddy";

export const PATHS = ["/orders", "/users", "/reports", "/coupons"] as const;

/** One drawn request: who sent it, the handler that answered (index), and the status. */
export interface Trip {
  readonly alice: boolean;
  /** Index in the chain of the handler that answered, or the chain length when none did. */
  readonly stop: number;
  readonly status: number | undefined;
}

export type Order = "authFirst" | "limitFirst";

/** Handler names in chain order for one order run. */
export function orderChain(order: Order): readonly string[] {
  return order === "authFirst"
    ? ["auth", "limit", "routes", "notFound"]
    : ["limit", "auth", "routes", "notFound"];
}

function handlersFor(order: Order): Named[] {
  const limiter = rateLimit(WORKLOAD.budget);
  const checks = order === "authFirst" ? [auth("good"), limiter] : [limiter, auth("good")];
  return [...checks, routes(PATHS), notFound];
}

/**
 * Requests `from` to `from + count - 1` of the lab's order workload (every fifth carries the
 * token), after running the earlier ones so the budget is where the lab had it.
 */
export function orderTrips(order: Order, from: number, count: number): Trip[] {
  const handlers = handlersFor(order);
  const trips: Trip[] = [];
  for (let i = 0; i < from + count; i++) {
    const alice = i % 5 === 0;
    const outcome = runChain(handlers, {
      path: "/orders",
      ip: "198.51.100.7",
      ...(alice ? { token: "good" } : {}),
    });
    if (i >= from)
      trips.push({ alice, stop: outcome.ran.length - 1, status: outcome.reply?.status });
  }
  return trips;
}

/** Five requests of the fall-off run: the fifth goes to a path no handler knows. */
export function falloffTrips(withNotFound: boolean): Trip[] {
  const handlers = [
    auth("good"),
    rateLimit(1000),
    routes(PATHS),
    ...(withNotFound ? [notFound] : []),
  ];
  return [0, 1, 2, 3, 4].map((i) => {
    const outcome = runChain(handlers, {
      path: i === 4 ? `/unknown-${i}` : "/orders",
      token: "good",
      ip: "198.51.100.7",
    });
    const stop = outcome.reply ? outcome.ran.length - 1 : handlers.length;
    return { alice: true, stop, status: outcome.reply?.status };
  });
}

/** Where the drawn order sample starts: the limit-first budget runs out inside it. */
export const ORDER_SAMPLE = { from: 296, count: 10 } as const;

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { added, order, falloff, bench, caddy } = RECORDED;
  switch (scene) {
    case "direct":
      return ok(added.direct.changed === PATHS.length && added.direct.lines === 4 * PATHS.length);
    case "chain":
      return ok(added.chain.changed === 1 && added.chain.added === 1 && added.chain.lines === 1);
    case "order": {
      const sample = orderTrips("limitFirst", ORDER_SAMPLE.from, ORDER_SAMPLE.count);
      return ok(
        order.authFirst.aliceOk === WORKLOAD.alice &&
          order.limitFirst.aliceOk < WORKLOAD.alice &&
          order.limitFirst.limitCounted === WORKLOAD.requests &&
          order.limitFirst.authRuns < order.authFirst.authRuns &&
          sample.some((trip) => trip.status === 429),
      );
    }
    case "falloff":
      return ok(
        falloff.noTerminal.emptyBodies === falloff.unknown &&
          falloff.notFound.status404 === falloff.unknown &&
          falloffTrips(false)[4]?.status === undefined &&
          falloffTrips(true)[4]?.status === 404,
      );
    case "cost":
      return ok(bench.rejectFirst16.ns < bench.pass1.ns && bench.pass16.ns > bench.pass4.ns);
    case "caddy":
      return ok(
        caddy.sorted[0] === "authentication" &&
          caddy.literal[0] === "static_response" &&
          caddy.snippet[0] === "authentication",
      );
  }
}
