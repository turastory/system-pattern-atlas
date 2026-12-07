import {
  compareReads,
  requestAt,
  rulesAt,
  systemFor,
  type Request,
  type System,
} from "@/snippets/strangler-fig/strangler";

/*
 * Thumbnail scenario (the "facade" scene below):
 * - Start: every request passes the facade and goes to the legacy system.
 * - Event: halfway through, the catalog endpoint moves to the new system.
 * - Notice: 4 of every 10 requests now land on the new system, the client changed nothing.
 */

/**
 * Fixed runs of the page's TypeScript example (snippets/strangler-fig/strangler.ts). Requests
 * come from the recorded runs' traffic mix; the facade's table at each step picks the system.
 * Both systems share one database: orders and each customer's order_count. The new system, as
 * first written, drops the fraction of the 10% tax and does not add to order_count.
 */

export interface ModernBehaviour {
  /** Rounds the tax half up like the legacy system. */
  readonly taxHalfUp: boolean;
  /** Adds one to customers.order_count with every new order, like the legacy system. */
  readonly countsOrders: boolean;
}

export interface SfScenario {
  /** false: the client is switched to the new system all at once, with no facade. */
  readonly facade: boolean;
  /** The migration step in force from request `from` on. */
  readonly schedule: readonly { readonly from: number; readonly step: number }[];
  readonly count: number;
  /** Requests sent after the mix. */
  readonly extra?: readonly Request[];
  readonly modern: ModernBehaviour;
  /** Order reads answered by the legacy system and compared with the new one. */
  readonly shadow?: readonly Request[];
}

export interface Served {
  readonly request: Request;
  readonly step: number;
  readonly system: System;
  /** The answer differs from the legacy system's (a shadow difference, or a wrong answer). */
  readonly wrong: boolean;
  /** Orders the customers' order_count misses after this request. */
  readonly drift: number;
}

export interface SfRun {
  readonly scenario: SfScenario;
  readonly served: readonly Served[];
}

/** The seeded subtotal of order `id` in cents, as in the recorded runs. */
export const subtotalOf = (id: number): number => 1000 + ((id * 37) % 1000);

/** Order total in cents with 10% tax. */
export const totalOf = (subtotal: number, halfUp: boolean): number =>
  subtotal + (halfUp ? Math.floor((subtotal * 10 + 50) / 100) : Math.floor((subtotal * 10) / 100));

const idOf = (path: string): number => Number(path.split("/").at(-1));

export const stepAt = (scenario: SfScenario, index: number): number =>
  scenario.schedule.filter((entry) => entry.from <= index).at(-1)?.step ?? 0;

export function simulate(scenario: SfScenario): SfRun {
  if (scenario.shadow) {
    const answer = (halfUp: boolean) => (request: Request) =>
      totalOf(subtotalOf(idOf(request.path)), halfUp);
    const { differ } = compareReads(
      scenario.shadow,
      answer(true),
      answer(scenario.modern.taxHalfUp),
    );
    return {
      scenario,
      served: scenario.shadow.map((request) => ({
        request,
        step: 1,
        system: "legacy",
        wrong: differ.includes(request),
        drift: 0,
      })),
    };
  }
  const requests = [
    ...Array.from({ length: scenario.count }, (_, i) => requestAt(i)),
    ...(scenario.extra ?? []),
  ];
  const missed = new Map<number, number>();
  let drift = 0;
  const served = requests.map((request, index): Served => {
    const step = stepAt(scenario, index);
    const system = scenario.facade
      ? systemFor(rulesAt(step), request.method, request.path)
      : "modern";
    let wrong = false;
    if (request.method === "POST") {
      if (system === "modern" && !scenario.modern.countsOrders) {
        const customer = (index % 20) + 1;
        missed.set(customer, (missed.get(customer) ?? 0) + 1);
        drift++;
      }
    } else if (request.path.startsWith("/orders/")) {
      wrong =
        system === "modern" &&
        !scenario.modern.taxHalfUp &&
        subtotalOf(idOf(request.path)) % 10 >= 5;
    } else if (request.path.startsWith("/customers/")) {
      // Either system reads the shared order_count.
      wrong = (missed.get(idOf(request.path)) ?? 0) > 0;
    }
    return { request, step, system, wrong, drift };
  });
  return { scenario, served };
}

export const onNew = (run: SfRun, done = run.served.length) =>
  run.served.slice(0, done).filter((item) => item.system === "modern").length;

export const wrongAnswers = (run: SfRun, done = run.served.length) =>
  run.served.slice(0, done).filter((item) => item.wrong).length;

export const driftAt = (run: SfRun, done = run.served.length) =>
  done === 0 ? 0 : (run.served[done - 1]?.drift ?? 0);

/* ---------- Scenes ---------- */

const FIRST_DRAFT: ModernBehaviour = { taxHalfUp: false, countsOrders: false };
const TAX_FIXED: ModernBehaviour = { taxHalfUp: true, countsOrders: false };
const FIXED: ModernBehaviour = { taxHalfUp: true, countsOrders: true };

export const SCENES = {
  bigbang: { facade: false, schedule: [{ from: 0, step: 4 }], count: 10, modern: FIRST_DRAFT },
  facade: {
    facade: true,
    schedule: [
      { from: 0, step: 0 },
      { from: 10, step: 1 },
    ],
    count: 20,
    modern: FIRST_DRAFT,
  },
  shadow: {
    facade: true,
    schedule: [{ from: 0, step: 1 }],
    count: 0,
    modern: FIRST_DRAFT,
    shadow: Array.from({ length: 8 }, (_, i) => ({ method: "GET", path: `/orders/${i + 1}` })),
  },
  writes: {
    facade: true,
    schedule: [{ from: 0, step: 3 }],
    count: 20,
    extra: [{ method: "GET", path: "/customers/8" }],
    modern: TAX_FIXED,
  },
  rollback: {
    facade: true,
    schedule: [
      { from: 0, step: 3 },
      { from: 10, step: 2 },
    ],
    count: 20,
    modern: TAX_FIXED,
  },
  done: { facade: true, schedule: [{ from: 0, step: 4 }], count: 10, modern: FIXED },
} as const satisfies Record<string, SfScenario>;

export type SceneId = keyof typeof SCENES;

export type Outcome = "all-at-once" | "first-step" | "found-diffs" | "drift" | "frozen" | "all-new";

/** How each scene ends, as its chapter tells it. */
export function outcomeOf(id: SceneId, run: SfRun = simulate(SCENES[id])): Outcome | "unexpected" {
  const all = run.served.length;
  switch (id) {
    case "bigbang":
      return onNew(run) === all && wrongAnswers(run) > 0 ? "all-at-once" : "unexpected";
    case "facade":
      return onNew(run, 10) === 0 && onNew(run) === 4 && wrongAnswers(run) === 0
        ? "first-step"
        : "unexpected";
    case "shadow":
      return wrongAnswers(run) > 0 && onNew(run) === 0 ? "found-diffs" : "unexpected";
    case "writes":
      return driftAt(run) > 0 && run.served.at(-1)?.wrong === true ? "drift" : "unexpected";
    case "rollback":
      return driftAt(run, 10) > 0 && driftAt(run) === driftAt(run, 10) ? "frozen" : "unexpected";
    case "done":
      return onNew(run) === all && driftAt(run) === 0 ? "all-new" : "unexpected";
  }
}

export const THUMBNAIL_SCENE: SceneId = "facade";
