import {
  RECORDED,
  TESTS,
  type TestName,
} from "@/entities/pattern/catalog/dependency-injection/recordedRuns";
import {
  MemoryUserStore,
  SignupService,
  systemClock,
  type Clock,
  type Mailer,
  type UserStore,
} from "@/snippets/dependency-injection/signup";

/*
 * Thumbnail scenario (the "injected" scene's contrast):
 * - Start: the same six signup tests, once for a service that builds its own store and mailer,
 *   once for a service that takes them in its constructor.
 * - Event: the tests run one by one with no database and no mail API.
 * - Notice: the first row fails five times; the second passes all six.
 */

/**
 * Two kinds of scene. A test scene runs the six tests of the recorded runs on one or two wirings
 * and fills a cell per test. `runTests` replays them on the page's TypeScript example
 * (snippets/dependency-injection/signup.ts): a hidden wiring is the example with the parts the
 * class would build for itself (a store and a mailer that need infrastructure, and the system
 * clock); an injected wiring gets fakes. A wiring scene walks the stages a program goes through
 * (compile, start, then the recorded requests) and stops where a dependency nobody wired is
 * found. The swap scene changes the mailer in the composition root.
 */

export type TestRow = "hiddenNoInfra" | "hiddenInfra" | "injectedFakes" | "injectedIntegration";
export type Wiring = "manual" | "container" | "locator";

export const SCENES = {
  hidden: { kind: "tests", rows: ["hiddenNoInfra", "hiddenInfra"] },
  injected: { kind: "tests", rows: ["injectedFakes", "injectedIntegration"] },
  root: { kind: "swap" },
  container: { kind: "wiring", rows: ["manual", "container"] },
  locator: { kind: "wiring", rows: ["manual", "container", "locator"] },
} as const satisfies Record<
  string,
  | { readonly kind: "tests"; readonly rows: readonly TestRow[] }
  | { readonly kind: "swap" }
  | { readonly kind: "wiring"; readonly rows: readonly Wiring[] }
>;

export type SceneId = keyof typeof SCENES;
export const THUMBNAIL_ROWS: readonly TestRow[] = ["hiddenNoInfra", "injectedFakes"];

/* ---------- Tests ---------- */

/** Whether each test passed on `row` in the recorded TypeScript runs. */
export function recordedResults(row: TestRow): readonly boolean[] {
  const failed: readonly string[] = RECORDED.ts[row].failed;
  return TESTS.map((name) => !failed.includes(name));
}

interface Case {
  readonly email: string;
  readonly existing?: readonly string[];
  readonly mailFails?: boolean;
  /** The signup time the test needs; the hidden wiring cannot set it. */
  readonly now?: string;
  readonly check: (
    result: Awaited<ReturnType<SignupService["signup"]>>,
    sent: number,
    stored: (email: string) => Promise<boolean>,
  ) => Promise<boolean>;
}

const CASES: Record<TestName, Case> = {
  "stores a new user": {
    email: " Kim@Example.com ",
    check: async (result, _sent, stored) =>
      result.status === "created" && (await stored("kim@example.com")),
  },
  "rejects a duplicate": {
    email: "kim@example.com",
    existing: ["kim@example.com"],
    check: async (result) => result.status === "rejected" && result.reason === "duplicate",
  },
  "rejects an invalid email": {
    email: "kim",
    check: async (result) => result.status === "rejected" && result.reason === "invalid_email",
  },
  "sends a welcome mail": {
    email: "lee@example.com",
    check: async (result, sent) => result.status === "created" && result.mailSent && sent === 1,
  },
  "ends the trial 14 days later across a leap day": {
    email: "park@example.com",
    now: "2024-02-20T10:00:00.000Z",
    check: async (result) =>
      result.status === "created" &&
      result.trialEndsAt.toISOString() === "2024-03-05T10:00:00.000Z",
  },
  "keeps the user when mail fails": {
    email: "choi@example.com",
    mailFails: true,
    check: async (result, _sent, stored) =>
      result.status === "created" && !result.mailSent && (await stored("choi@example.com")),
  },
};

/** The parts a hidden wiring builds for itself when the database or the mail API is missing. */
const missing: UserStore & Mailer = {
  has: () => Promise.reject(new Error("no such table: users")),
  add: () => Promise.reject(new Error("no such table: users")),
  send: () => Promise.reject(new Error("connect ECONNREFUSED")),
};

class RecordingMailer implements Mailer {
  sent = 0;
  private readonly accepts: boolean;
  constructor(accepts: boolean) {
    this.accepts = accepts;
  }
  async send(): Promise<boolean> {
    if (this.accepts) this.sent++;
    return this.accepts;
  }
}

/**
 * Runs the six tests on a wiring of the example. `hiddenNoInfra`: missing store and mailer,
 * system clock. `hiddenInfra`: working store and mailer, system clock. `injectedFakes`: fakes
 * and a fixed clock. (`injectedIntegration` needs real infrastructure and is recorded only.)
 */
export async function runTests(row: Exclude<TestRow, "injectedIntegration">): Promise<boolean[]> {
  const out: boolean[] = [];
  for (const name of TESTS) {
    const item = CASES[name];
    const store = new MemoryUserStore();
    for (const email of item.existing ?? []) await store.add(email, new Date(0));
    const mailer = new RecordingMailer(!item.mailFails);
    const clock: Clock =
      row === "injectedFakes"
        ? { now: () => new Date(item.now ?? "2026-12-07T09:00:00.000Z") }
        : systemClock;
    const service =
      row === "hiddenNoInfra"
        ? new SignupService(missing, missing, clock)
        : new SignupService(store, mailer, clock);
    try {
      const result = await service.signup(item.email);
      out.push(await item.check(result, mailer.sent, (email) => store.has(email)));
    } catch {
      out.push(false);
    }
  }
  return out;
}

/* ---------- Wiring ---------- */

export const STAGES = [
  "compile",
  "startup",
  ...RECORDED.wiring.requests.map((_, i) => `request-${i + 1}`),
];

/** Index in STAGES where each wiring found the missing dependency, from the recorded runs. */
export function foundAt(wiring: Wiring): number {
  const w: {
    readonly manualTscErrors: number;
    readonly containerTscErrors: number;
    readonly containerStartup: string;
    readonly locatorTscErrors: number;
    readonly locatorStartup: string;
    readonly locatorFailedAt: number;
  } = RECORDED.wiring;
  if (wiring === "manual") return w.manualTscErrors > 0 ? 0 : -1;
  if (wiring === "container")
    return w.containerTscErrors === 0 && w.containerStartup !== "ok" ? 1 : -1;
  return w.locatorTscErrors === 0 && w.locatorStartup === "ok" ? 1 + w.locatorFailedAt : -1;
}

/* ---------- Outcomes ---------- */

export type Outcome = "needs-infra" | "runs-anywhere" | "one-file" | "at-startup" | "at-request";

export function outcomeOf(id: SceneId): Outcome | "unexpected" {
  const passed = (row: TestRow) => recordedResults(row).filter(Boolean).length;
  switch (id) {
    case "hidden":
      return passed("hiddenNoInfra") === 1 && passed("hiddenInfra") === 5
        ? "needs-infra"
        : "unexpected";
    case "injected":
      return passed("injectedFakes") === 6 && passed("injectedIntegration") === 6
        ? "runs-anywhere"
        : "unexpected";
    case "root":
      return RECORDED.swap.injectedFilesEdited.length === 1 &&
        RECORDED.swap.hiddenFilesEdited.length === RECORDED.swap.hiddenNewSites.length
        ? "one-file"
        : "unexpected";
    case "container":
      return foundAt("manual") === 0 && foundAt("container") === 1 ? "at-startup" : "unexpected";
    case "locator":
      return STAGES[foundAt("locator")] === "request-6" &&
        RECORDED.wiring.requests[RECORDED.wiring.locatorFailedAt - 1] === "invite"
        ? "at-request"
        : "unexpected";
  }
}
