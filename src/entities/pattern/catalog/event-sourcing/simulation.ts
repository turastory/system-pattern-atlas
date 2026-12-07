import {
  apply,
  EMPTY,
  load,
  MemoryEventStore,
  SnapshotStore,
  stateAt,
  withdraw,
  InsufficientFundsError,
  WrongExpectedVersionError,
  type Account,
  type NewEvent,
  type StoredEvent,
} from "@/snippets/event-sourcing/eventStore";

/*
 * Thumbnail scenario (the "replay" scene below):
 * - Start: an empty account stream.
 * - Event: Opened, +100, -30 and +5 are appended one by one, then folded from the first.
 * - Notice: nothing is overwritten; the balance 75 is computed from the four events.
 */

/**
 * Fixed runs of the page's TypeScript example (snippets/event-sourcing/eventStore.ts), one frame
 * per step: an append, one event folded into the state, a version check. Amounts are small
 * whole numbers so the stage can print them; the recorded runs used won.
 */

export type SceneId = "overwrite" | "replay" | "temporal" | "snapshot" | "conflict" | "upcast";

export type Writer = "A" | "B";

export type Caption =
  | { readonly kind: "start" }
  | { readonly kind: "read-row"; readonly who: Writer; readonly balance: number }
  | { readonly kind: "write-row"; readonly who: Writer; readonly balance: number }
  | { readonly kind: "append"; readonly version: number; readonly label: string }
  | { readonly kind: "apply"; readonly version: number; readonly balance: number }
  | { readonly kind: "cutoff"; readonly at: string; readonly version: number }
  | { readonly kind: "snapshot"; readonly version: number; readonly balance: number }
  | {
      readonly kind: "load";
      readonly who: Writer;
      readonly version: number;
      readonly balance: number;
    }
  | { readonly kind: "appended"; readonly who: Writer; readonly version: number }
  | {
      readonly kind: "conflict";
      readonly who: Writer;
      readonly expected: number;
      readonly actual: number;
    }
  | { readonly kind: "insufficient"; readonly who: Writer; readonly balance: number }
  | { readonly kind: "v1-as-zero"; readonly version: number }
  | { readonly kind: "upcast"; readonly version: number };

export interface WriterView {
  readonly name: Writer;
  /** The balance this writer decided on, or null before it read. */
  readonly balance: number | null;
  readonly status: "idle" | "read" | "ok" | "rejected";
}

export interface Frame {
  readonly caption: Caption;
  /** Events stored at this frame. */
  readonly tape: readonly StoredEvent[];
  /** Versions folded into `state` so far, in order. */
  readonly folded: readonly number[];
  /** Versions read without the upcaster, as 0 (the upcast scene's first pass). */
  readonly misread: readonly number[];
  readonly state: Account | null;
  /** The overwrite scene's single row. */
  readonly row: number | null;
  readonly writers: readonly WriterView[];
  readonly snapshots: readonly number[];
  /** The temporal scene's cutoff: the last version recorded at or before it. */
  readonly cutoff: { readonly at: string; readonly version: number } | null;
}

export interface Run {
  readonly scene: SceneId;
  readonly frames: readonly Frame[];
}

const BLANK: Omit<Frame, "caption"> = {
  tape: [],
  folded: [],
  misread: [],
  state: null,
  row: null,
  writers: [],
  snapshots: [],
  cutoff: null,
};

const money = (amount: number) => ({ money: { amount, currency: "KRW" } });
const deposit = (amount: number): NewEvent => ({
  type: "Deposited",
  schemaVersion: 2,
  data: money(amount),
});
const withdrawal = (amount: number): NewEvent => ({
  type: "Withdrawn",
  schemaVersion: 2,
  data: money(amount),
});
const opened: NewEvent = { type: "Opened", schemaVersion: 2, data: {} };

/** Short label of an event on the stage: "+100", "-30", "open". */
export function eventLabel(event: NewEvent): string {
  const amount =
    "money" in event.data
      ? event.data.money.amount
      : "amount" in event.data
        ? event.data.amount
        : 0;
  if (event.type === "Deposited") return `+${amount}`;
  if (event.type === "Withdrawn") return `-${amount}`;
  return "open";
}

/** Hours of the temporal scene's events, as recorded times. */
export const HOURS = ["09:00", "10:00", "11:00", "12:00"] as const;
export const AS_OF = "11:30";
const at = (time: string) => Date.parse(`2026-12-01T${time}:00+09:00`);

/** Folds `events` one frame at a time, from `start`. */
function foldFrames(
  base: Omit<Frame, "caption">,
  events: readonly StoredEvent[],
  start: Account,
  useUpcaster = true,
): Frame[] {
  const frames: Frame[] = [];
  let state = start;
  let folded = [...base.folded];
  let misread = [...base.misread];
  for (const event of events) {
    state = apply(state, event, useUpcaster);
    folded = [...folded, event.version];
    const misreadNow = !useUpcaster && event.schemaVersion === 1;
    if (misreadNow) misread = [...misread, event.version];
    frames.push({
      ...base,
      folded,
      misread,
      state,
      caption: misreadNow
        ? { kind: "v1-as-zero", version: event.version }
        : useUpcaster && event.schemaVersion === 1
          ? { kind: "upcast", version: event.version }
          : { kind: "apply", version: event.version, balance: state.balance },
    });
  }
  return frames;
}

function overwrite(): Frame[] {
  // The plain approach: one row, read then overwritten by each writer.
  let row = 100;
  const frames: Frame[] = [{ ...BLANK, row, caption: { kind: "start" } }];
  const a = row;
  frames.push({
    ...BLANK,
    row,
    writers: [
      { name: "A", balance: a, status: "read" },
      { name: "B", balance: null, status: "idle" },
    ],
    caption: { kind: "read-row", who: "A", balance: a },
  });
  const b = row;
  frames.push({
    ...BLANK,
    row,
    writers: [
      { name: "A", balance: a, status: "read" },
      { name: "B", balance: b, status: "read" },
    ],
    caption: { kind: "read-row", who: "B", balance: b },
  });
  row = a - 70;
  frames.push({
    ...BLANK,
    row,
    writers: [
      { name: "A", balance: a, status: "ok" },
      { name: "B", balance: b, status: "read" },
    ],
    caption: { kind: "write-row", who: "A", balance: row },
  });
  row = b - 50;
  frames.push({
    ...BLANK,
    row,
    writers: [
      { name: "A", balance: a, status: "ok" },
      { name: "B", balance: b, status: "ok" },
    ],
    caption: { kind: "write-row", who: "B", balance: row },
  });
  return frames;
}

function replayScene(): Frame[] {
  const store = new MemoryEventStore();
  const frames: Frame[] = [{ ...BLANK, caption: { kind: "start" } }];
  for (const event of [opened, deposit(100), withdrawal(30), deposit(5)]) {
    const version = store.append("acct", store.version("acct"), [event]);
    frames.push({
      ...BLANK,
      tape: store.read("acct"),
      caption: { kind: "append", version, label: eventLabel(event) },
    });
  }
  const tape = store.read("acct");
  return [...frames, ...foldFrames({ ...BLANK, tape, state: EMPTY }, tape, EMPTY)];
}

function temporal(): Frame[] {
  const store = new MemoryEventStore();
  [opened, deposit(100), withdrawal(30), deposit(5)].forEach((event, i) =>
    store.append("acct", i, [event], at(HOURS[i] ?? "09:00")),
  );
  const tape = store.read("acct");
  const included = store.read("acct", 0, at(AS_OF));
  const cutoff = { at: AS_OF, version: included.at(-1)?.version ?? 0 };
  const base = { ...BLANK, tape, cutoff, state: EMPTY };
  return [
    { ...base, caption: { kind: "cutoff", ...cutoff } },
    ...foldFrames(base, included, EMPTY),
  ];
}

export const SNAPSHOT_EVERY = 4;

function snapshot(): Frame[] {
  const store = new MemoryEventStore();
  const snapshots = new SnapshotStore();
  const taken: number[] = [];
  for (let i = 1; i <= 10; i++) {
    store.append("acct", i - 1, [i % 2 === 1 ? deposit(10) : withdrawal(4)]);
    if (i % SNAPSHOT_EVERY === 0) {
      snapshots.save("acct", load(store, "acct", snapshots).state);
      taken.push(i);
    }
  }
  const tape = store.read("acct");
  const latest = snapshots.latest("acct") ?? EMPTY;
  const base = { ...BLANK, tape, snapshots: taken };
  const fromSnapshot = { ...base, state: latest };
  return [
    { ...base, caption: { kind: "start" } },
    {
      ...fromSnapshot,
      caption: { kind: "snapshot", version: latest.version, balance: latest.balance },
    },
    ...foldFrames(fromSnapshot, store.read("acct", latest.version), latest),
  ];
}

function conflict(): Frame[] {
  const store = new MemoryEventStore();
  store.append("acct", 0, [deposit(100)]);
  const frames: Frame[] = [{ ...BLANK, tape: store.read("acct"), caption: { kind: "start" } }];
  const a = load(store, "acct").state;
  const b = load(store, "acct").state;
  const writers = (sa: WriterView["status"], ba: number | null, sb: WriterView["status"]) => [
    { name: "A" as const, balance: a.balance, status: sa },
    { name: "B" as const, balance: ba, status: sb },
  ];
  frames.push({
    ...BLANK,
    tape: store.read("acct"),
    writers: writers("read", null, "idle"),
    caption: { kind: "load", who: "A", version: a.version, balance: a.balance },
  });
  frames.push({
    ...BLANK,
    tape: store.read("acct"),
    writers: writers("read", b.balance, "read"),
    caption: { kind: "load", who: "B", version: b.version, balance: b.balance },
  });
  const version = withdraw(store, "acct", a, 70);
  frames.push({
    ...BLANK,
    tape: store.read("acct"),
    writers: writers("ok", b.balance, "read"),
    caption: { kind: "appended", who: "A", version },
  });
  try {
    withdraw(store, "acct", b, 50);
  } catch (error) {
    if (!(error instanceof WrongExpectedVersionError)) throw error;
    frames.push({
      ...BLANK,
      tape: store.read("acct"),
      writers: writers("ok", b.balance, "rejected"),
      caption: { kind: "conflict", who: "B", expected: error.expected, actual: error.actual },
    });
  }
  const reloaded = load(store, "acct").state;
  try {
    withdraw(store, "acct", reloaded, 50);
  } catch (error) {
    if (!(error instanceof InsufficientFundsError)) throw error;
    frames.push({
      ...BLANK,
      tape: store.read("acct"),
      state: reloaded,
      writers: writers("ok", reloaded.balance, "rejected"),
      caption: { kind: "insufficient", who: "B", balance: reloaded.balance },
    });
  }
  return frames;
}

function upcastScene(): Frame[] {
  const store = new MemoryEventStore();
  const v1: NewEvent = { type: "Deposited", schemaVersion: 1, data: { amount: 10 } };
  store.append("acct", 0, [v1, v1, v1, deposit(10), deposit(10)]);
  const tape = store.read("acct");
  const naive = foldFrames({ ...BLANK, tape, state: EMPTY }, tape, EMPTY, false);
  const upcast = foldFrames({ ...BLANK, tape, state: EMPTY }, tape, EMPTY);
  return [{ ...BLANK, tape, caption: { kind: "start" } }, ...naive, ...upcast];
}

const BUILD: Record<SceneId, () => Frame[]> = {
  overwrite,
  replay: replayScene,
  temporal,
  snapshot,
  conflict,
  upcast: upcastScene,
};

export const SCENES = Object.keys(BUILD) as SceneId[];

export function simulate(scene: SceneId): Run {
  return { scene, frames: BUILD[scene]() };
}

/* ---------- Reading a run ---------- */

export const lastFrame = (run: Run): Frame =>
  run.frames.at(-1) ?? { ...BLANK, caption: { kind: "start" } };

/** Events folded in the run's final load (after the snapshot, if any). */
export const eventsRead = (run: Run): number => lastFrame(run).folded.length;

/** The current balance of the run's stream, folding every stored event with the upcaster. */
export const currentBalance = (run: Run): number =>
  lastFrame(run).tape.reduce((state, event) => apply(state, event), EMPTY).balance;

/** Balance of the upcast scene's first pass, which read v1 events without the upcaster. */
export function naiveBalance(run: Run): number {
  const frames = run.frames.filter((frame) => frame.caption.kind !== "start");
  const firstPass = frames[lastFrame(run).tape.length - 1];
  return firstPass?.state?.balance ?? 0;
}

export type Outcome = "lost-update" | "rebuilt" | "as-of" | "short-replay" | "rejected" | "upcast";

/** How each scene ends, as its chapter tells it. */
export function outcomeOf(scene: SceneId, run: Run = simulate(scene)): Outcome | "unexpected" {
  const end = lastFrame(run);
  switch (scene) {
    case "overwrite":
      return end.row === 50 && end.tape.length === 0 ? "lost-update" : "unexpected";
    case "replay":
      return end.state?.balance === currentBalance(run) && eventsRead(run) === end.tape.length
        ? "rebuilt"
        : "unexpected";
    case "temporal": {
      const store = new MemoryEventStore();
      end.tape.forEach((event, i) => store.append("acct", i, [event], event.recordedAt));
      const asOf = stateAt(store, "acct", at(AS_OF)).balance;
      return end.state?.balance === asOf && asOf !== currentBalance(run) ? "as-of" : "unexpected";
    }
    case "snapshot":
      return end.state?.balance === currentBalance(run) && eventsRead(run) < end.tape.length / 2
        ? "short-replay"
        : "unexpected";
    case "conflict":
      return end.caption.kind === "insufficient" && end.tape.length === 2
        ? "rejected"
        : "unexpected";
    case "upcast":
      return end.state?.balance === currentBalance(run) && naiveBalance(run) < currentBalance(run)
        ? "upcast"
        : "unexpected";
  }
}

export const THUMBNAIL_SCENE: SceneId = "replay";
