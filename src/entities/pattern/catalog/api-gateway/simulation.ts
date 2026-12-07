import {
  Gateway,
  routeOf,
  type BucketConfig,
  type Route,
  type Token,
} from "@/snippets/api-gateway/gateway";

/*
 * Thumbnail scenario (the "offload" scene below):
 * - Start: a client sends six requests to the gateway, some without a valid token.
 * - Event: the gateway answers 401 to those itself and routes the rest by path.
 * - Notice: orders and users only ever receive requests with a verified user.
 */

/**
 * Fixed runs of the page's TypeScript example (snippets/api-gateway/gateway.ts). Each request
 * goes from the client either straight to a service or through the gateway, which checks the
 * token, takes a token from the user's bucket and picks the service by path.
 */

export type ServiceId = "orders" | "users" | "home";
export type NodeId = "client" | "gateway" | ServiceId;

export const ROUTES: readonly Route[] = [
  { prefix: "/orders/", service: "orders" },
  { prefix: "/users/", service: "users" },
  { prefix: "/home/", service: "home" },
];

export interface GwRequest {
  readonly path: string;
  readonly token: Token;
  readonly atMs: number;
  /** Requests with the same screen number fill one client screen. */
  readonly screen?: number;
}

export interface GwScenario {
  /** false: the client calls every service at its own address. */
  readonly gateway: boolean;
  /** Who checks the token. */
  readonly authAt: "service" | "gateway";
  readonly perUser?: BucketConfig;
  readonly gatewayDown?: boolean;
  /** One client round trip, and one call inside the network (ms). */
  readonly rttMs: number;
  readonly internalMs: number;
  readonly requests: readonly GwRequest[];
}

export interface Hop {
  readonly request: GwRequest;
  /** 0 when nothing answered (the gateway is down). */
  readonly status: number;
  /** Where the request stopped: the gateway, or the service it reached. */
  readonly stopAt: NodeId;
  /** Services that did work for it (the aggregator's two calls included). */
  readonly reached: readonly ServiceId[];
  /** Client time for this request: one round trip, plus internal calls. */
  readonly ms: number;
}

export interface GwRun {
  readonly scenario: GwScenario;
  readonly hops: readonly Hop[];
}

const valid = (sub: string): Token => ({ kind: "valid", sub });
const missing: Token = { kind: "missing" };
const invalid: Token = { kind: "invalid" };

export function simulate(scenario: GwScenario): GwRun {
  const gateway = new Gateway({ routes: ROUTES, perUser: scenario.perUser });
  const { rttMs, internalMs } = scenario;
  const hops = scenario.requests.map((request): Hop => {
    const service = routeOf(ROUTES, request.path)?.service as ServiceId | undefined;
    if (scenario.gateway && scenario.gatewayDown)
      return { request, status: 0, stopAt: "gateway", reached: [], ms: rttMs };
    if (!scenario.gateway || scenario.authAt === "service") {
      // Each service checks the token itself, so a bad request still costs it work.
      if (!service) return { request, status: 404, stopAt: "gateway", reached: [], ms: rttMs };
      const extra = scenario.gateway ? internalMs : 0;
      const status = request.token.kind === "valid" ? 200 : 401;
      return { request, status, stopAt: service, reached: [service], ms: rttMs + extra };
    }
    const decision = gateway.handle(request);
    if (decision.status !== 200)
      return { request, status: decision.status, stopAt: "gateway", reached: [], ms: rttMs };
    const target = decision.service as ServiceId;
    const reached: ServiceId[] = target === "home" ? ["home", "orders", "users"] : [target];
    // The aggregator calls both services at once: one more internal call, not two.
    const ms = rttMs + internalMs * (target === "home" ? 2 : 1);
    return { request, status: 200, stopAt: target, reached, ms };
  });
  return { scenario, hops };
}

/** Requests each service received, after `done` hops. */
export function receivedBy(run: GwRun, done: number): Record<ServiceId, number> {
  const counts: Record<ServiceId, number> = { orders: 0, users: 0, home: 0 };
  for (const hop of run.hops.slice(0, done)) for (const id of hop.reached) counts[id]++;
  return counts;
}

/** Of those, requests a service had to refuse itself (no valid token). */
export const refusedAtServices = (run: GwRun, done = run.hops.length) =>
  run.hops.slice(0, done).filter((hop) => hop.stopAt !== "gateway" && hop.status === 401).length;

export const stoppedAtGateway = (run: GwRun, status: number, done = run.hops.length) =>
  run.hops.slice(0, done).filter((hop) => hop.stopAt === "gateway" && hop.status === status).length;

/** Client time per screen, in screen order. */
export function screenMs(run: GwRun): number[] {
  const screens = new Map<number, number>();
  for (const hop of run.hops) {
    const screen = hop.request.screen ?? 0;
    screens.set(screen, (screens.get(screen) ?? 0) + hop.ms);
  }
  return [...screens.entries()].toSorted(([a], [b]) => a - b).map(([, ms]) => ms);
}

/* ---------- Scenes ---------- */

/** Six requests from one client: two need a token the services won't accept. */
const MIXED: readonly GwRequest[] = [
  { path: "/orders/1", token: valid("user-42"), atMs: 0 },
  { path: "/users/1", token: valid("user-42"), atMs: 0 },
  { path: "/orders/2", token: missing, atMs: 0 },
  { path: "/users/2", token: valid("user-42"), atMs: 0 },
  { path: "/orders/3", token: invalid, atMs: 0 },
  { path: "/users/3", token: valid("user-42"), atMs: 0 },
];

/** user-42 sends 8 at once, then user-7 sends 2. */
const BURST: readonly GwRequest[] = [
  ...Array.from({ length: 8 }, (_, i) => ({
    path: `/orders/${i + 1}`,
    token: valid("user-42"),
    atMs: 0,
  })),
  { path: "/orders/9", token: valid("user-7"), atMs: 0 },
  { path: "/users/7", token: valid("user-7"), atMs: 0 },
];

/** Screen 1 asks orders and users one after another; screen 2 asks /home once. */
const SCREENS: readonly GwRequest[] = [
  { path: "/orders/1", token: valid("user-42"), atMs: 0, screen: 1 },
  { path: "/users/1", token: valid("user-42"), atMs: 0, screen: 1 },
  { path: "/home/1", token: valid("user-42"), atMs: 0, screen: 2 },
];

const NET = { rttMs: 50, internalMs: 2 } as const;

export const SCENES = {
  direct: { gateway: false, authAt: "service", ...NET, requests: MIXED },
  routing: { gateway: true, authAt: "service", ...NET, requests: MIXED },
  offload: { gateway: true, authAt: "gateway", ...NET, requests: MIXED },
  limit: {
    gateway: true,
    authAt: "gateway",
    perUser: { maxTokens: 4, tokensPerFill: 2, fillIntervalMs: 1000 },
    ...NET,
    requests: BURST,
  },
  aggregate: { gateway: true, authAt: "gateway", ...NET, requests: SCREENS },
  down: { gateway: true, authAt: "gateway", gatewayDown: true, ...NET, requests: SCREENS },
} as const satisfies Record<string, GwScenario>;

export type SceneId = keyof typeof SCENES;

export type Outcome =
  "checked-everywhere" | "one-address" | "offloaded" | "limited" | "one-trip" | "all-down";

/** How each scene ends, as its chapter tells it. */
export function outcomeOf(id: SceneId, run: GwRun = simulate(SCENES[id])): Outcome | "unexpected" {
  const received = receivedBy(run, run.hops.length);
  switch (id) {
    case "direct":
      return refusedAtServices(run) === 2 ? "checked-everywhere" : "unexpected";
    case "routing":
      return refusedAtServices(run) === 2 && run.hops.every((hop) => hop.status !== 404)
        ? "one-address"
        : "unexpected";
    case "offload":
      return stoppedAtGateway(run, 401) === 2 && refusedAtServices(run) === 0
        ? "offloaded"
        : "unexpected";
    case "limit":
      return stoppedAtGateway(run, 429) > 0 && received.orders + received.users === 6
        ? "limited"
        : "unexpected";
    case "aggregate": {
      const [chatty, aggregated] = screenMs(run);
      return aggregated !== undefined && chatty !== undefined && aggregated < chatty
        ? "one-trip"
        : "unexpected";
    }
    case "down":
      return run.hops.every((hop) => hop.status === 0) ? "all-down" : "unexpected";
  }
}

export const THUMBNAIL_SCENE: SceneId = "offload";
