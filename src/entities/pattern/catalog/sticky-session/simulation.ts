import { AffinityBalancer, Sessions, type Policy } from "@/snippets/sticky-session/affinity";

/*
 * Thumbnail scenario (the "remove" scene below):
 * - Start: nine users log in through a balancer with a sticky cookie; each stays on a, b or c.
 * - Event: c is removed between two rounds of calls.
 * - Notice: only c's users get a 401, log in again on a or b, and stay there.
 */

/**
 * A small fixed run of the page's TypeScript example (snippets/sticky-session/affinity.ts):
 * users log in once, then call GET /me. A call answers 401 when the backend that got it has no
 * such session. Round 1 runs `calls` calls per user; an optional event changes the backends;
 * round 2 runs `round2Calls` more, where a user who gets a 401 logs in again, as the recorded
 * lab client does. Calls are interleaved user by user so round robin can't line up by chance.
 */

export const BACKENDS = ["a", "b", "c"] as const;
export const NAT_IP = "203.0.113.10";

export type SessionPlace = "memory" | "store";

export interface Scenario {
  readonly policy: Policy;
  readonly sessions: SessionPlace;
  readonly users: number;
  readonly calls: number;
  /** The first `natUsers` users share one address behind NAT. */
  readonly natUsers?: number;
  readonly event?: { readonly kind: "remove" | "add"; readonly backend: string };
  readonly round2Calls?: number;
  /** Users who first appear in round 2. */
  readonly newUsers?: number;
}

export interface Step {
  readonly user: number;
  readonly kind: "login" | "me";
  readonly backend: string;
  /** 200 or 401; a login is always 200. */
  readonly status: 200 | 401;
  readonly round: 1 | 2;
}

export interface Run {
  readonly scenario: Scenario;
  readonly steps: readonly Step[];
  /** Index of the first round-2 step: the event happens just before it. */
  readonly eventAt: number | null;
  readonly before: readonly string[];
  readonly after: readonly string[];
}

export const userIp = (scenario: Scenario, user: number): string =>
  user < (scenario.natUsers ?? 0) ? NAT_IP : `10.${user + 1}.0.7`;

export function simulate(scenario: Scenario): Run {
  const before = [...BACKENDS] as string[];
  const lb = new AffinityBalancer(scenario.policy, before);
  const sessions = new Sessions(scenario.sessions);
  const cookies = new Map<number, string>();
  const sids = new Map<number, string>();
  const steps: Step[] = [];
  let logins = 0;

  const send = (user: number, kind: Step["kind"], round: 1 | 2) => {
    const cookie = cookies.get(user);
    const pick = lb.pick({ clientIp: userIp(scenario, user), ...(cookie ? { cookie } : {}) });
    if (pick.setCookie) cookies.set(user, pick.setCookie);
    if (kind === "login") {
      const sid = `s${logins++}`;
      sids.set(user, sid);
      sessions.create(pick.backend, sid);
      steps.push({ user, kind, backend: pick.backend, status: 200, round });
      return 200;
    }
    const status = sessions.has(pick.backend, sids.get(user) ?? "") ? 200 : 401;
    steps.push({ user, kind, backend: pick.backend, status, round });
    return status;
  };

  for (let call = 0; call < scenario.calls; call++)
    for (let user = 0; user < scenario.users; user++) {
      if (call === 0) send(user, "login", 1);
      send(user, "me", 1);
    }

  let eventAt: number | null = null;
  let after = before;
  if (scenario.event) {
    eventAt = steps.length;
    const { kind, backend } = scenario.event;
    after = kind === "remove" ? before.filter((name) => name !== backend) : [...before, backend];
    lb.setBackends(after);
    if (kind === "remove") sessions.drop(backend);
    const everyone = scenario.users + (scenario.newUsers ?? 0);
    for (let call = 0; call < (scenario.round2Calls ?? 0); call++)
      for (let user = 0; user < everyone; user++) {
        if (call === 0 && user >= scenario.users) send(user, "login", 2);
        if (send(user, "me", 2) === 401) send(user, "login", 2);
      }
  }
  return { scenario, steps, eventAt, before, after };
}

/* ---------- Reading a run ---------- */

export const calls = (run: Run, round?: 1 | 2) =>
  run.steps.filter((step) => step.kind === "me" && (round === undefined || step.round === round));

export const unauthorized = (run: Run, round?: 1 | 2) =>
  calls(run, round).filter((step) => step.status === 401).length;

/** GET /me calls each backend answered. */
export function callsBy(run: Run, round?: 1 | 2): Record<string, number> {
  const out: Record<string, number> = {};
  for (const name of [...run.before, ...run.after]) out[name] = 0;
  for (const step of calls(run, round)) out[step.backend] = (out[step.backend] ?? 0) + 1;
  return out;
}

/** Users who got at least one 401 in `round`. */
export const usersWith401 = (run: Run, round: 1 | 2) =>
  new Set(
    calls(run, round)
      .filter((step) => step.status === 401)
      .map((step) => step.user),
  ).size;

/** Round-1 users whose round-2 calls reached a backend that was added. */
export function existingUsersOn(run: Run, backend: string): number {
  const users = new Set<number>();
  for (const step of calls(run, 2))
    if (step.user < run.scenario.users && step.backend === backend) users.add(step.user);
  return users.size;
}

/** The backend that answered `user`'s latest call up to step `upto` (exclusive). */
export function homeOf(run: Run, user: number, upto: number): string | null {
  for (let i = Math.min(upto, run.steps.length) - 1; i >= 0; i--) {
    const step = run.steps[i];
    if (step?.user === user) return step.backend;
  }
  return null;
}

/** Sessions each backend holds in memory after step `upto` (exclusive). */
export function sessionsAt(run: Run, upto: number): Record<string, number> {
  const out: Record<string, number> = {};
  const owner = new Map<number, string>();
  for (let i = 0; i < Math.min(upto, run.steps.length); i++) {
    if (i === run.eventAt && run.scenario.event?.kind === "remove")
      for (const [user, backend] of owner)
        if (backend === run.scenario.event.backend) owner.delete(user);
    const step = run.steps[i];
    if (step?.kind === "login") owner.set(step.user, step.backend);
  }
  for (const name of [...new Set([...run.before, ...run.after])]) out[name] = 0;
  for (const backend of owner.values()) out[backend] = (out[backend] ?? 0) + 1;
  return out;
}

/* ---------- Scenes ---------- */

const BASE = { users: 9, calls: 3 } as const;

export const SCENES = {
  none: { ...BASE, policy: "none", sessions: "memory" },
  cookie: { ...BASE, policy: "cookie", sessions: "memory" },
  nat: { ...BASE, policy: "client-ip", sessions: "memory", natUsers: 6 },
  remove: {
    ...BASE,
    policy: "cookie",
    sessions: "memory",
    event: { kind: "remove", backend: "c" },
    round2Calls: 2,
  },
  add: {
    ...BASE,
    policy: "cookie",
    sessions: "memory",
    event: { kind: "add", backend: "d" },
    round2Calls: 2,
    newUsers: 3,
  },
  store: {
    ...BASE,
    policy: "none",
    sessions: "store",
    event: { kind: "remove", backend: "c" },
    round2Calls: 2,
  },
} as const satisfies Record<string, Scenario>;

export type SceneId = keyof typeof SCENES;

export type Outcome = "broken" | "kept" | "skewed" | "lost" | "new-only" | "no-401";

/** How each scene ends, as its chapter tells it. */
export function outcomeOf(id: SceneId, run: Run = simulate(SCENES[id])): Outcome | "unexpected" {
  const by = callsBy(run);
  switch (id) {
    case "none":
      return unauthorized(run) > calls(run).length / 2 ? "broken" : "unexpected";
    case "cookie":
      return unauthorized(run) === 0 ? "kept" : "unexpected";
    case "nat": {
      const top = Math.max(...Object.values(by));
      return unauthorized(run) === 0 && top > calls(run).length / 2 ? "skewed" : "unexpected";
    }
    case "remove":
      return unauthorized(run, 1) === 0 && unauthorized(run, 2) > 0 && (by.c ?? 0) > 0
        ? "lost"
        : "unexpected";
    case "add":
      return unauthorized(run) === 0 && existingUsersOn(run, "d") === 0 && (by.d ?? 0) > 0
        ? "new-only"
        : "unexpected";
    case "store":
      return unauthorized(run) === 0 && callsBy(run, 2).c === 0 ? "no-401" : "unexpected";
  }
}

export const THUMBNAIL_SCENE: SceneId = "remove";
