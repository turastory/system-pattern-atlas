import { allToAllMessages, suspicionTimeoutMs } from "@/snippets/gossip-protocol/swim";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): one recorded memberlist broadcast in 16 nodes.
 * - Start: node n000 queues a user message; the other 15 nodes have not heard it.
 * - Event: every node that hears it passes it on to random members in its next gossip rounds.
 * - Notice: the whole ring is covered within a few hundred ms, a few hops from the source.
 */

/**
 * Most gossip scenes replay recorded hashicorp/memberlist runs (research/verify/gossip-protocol,
 * copied to evidence/verify/gossip-protocol/results.tsv): N nodes in one process on 127.0.0.1
 * with DefaultLANConfig, tc netem dropping packets on lo for the lossy cases. The all-to-all scene
 * is arithmetic: n(n-1) heartbeat messages per interval. Times are ms after the case's event.
 */

/** One results.tsv row: case, n, run, node, kind, ms, value, note. */
export type RecordedRow = readonly [string, number, number, string, string, number, string, string];

export interface RecordedData {
  readonly date: string;
  readonly image: string;
  readonly go: string;
  readonly memberlist: string;
  readonly rows: readonly RecordedRow[];
}

/** memberlist DefaultLANConfig values the recorded runs used (config.go, v0.5.4). */
export const LAN = {
  ProbeIntervalMs: 1_000,
  ProbeTimeoutMs: 500,
  GossipIntervalMs: 200,
  GossipNodes: 3,
  IndirectChecks: 3,
  SuspicionMult: 4,
  RetransmitMult: 4,
} as const;

export const SIZES = [8, 16, 32, 64, 128] as const;

/* ---------- Spread of one user message ---------- */

export interface Receipt {
  readonly node: string;
  readonly ms: number;
  readonly hop: number;
}

export interface SpreadRun {
  readonly n: number;
  readonly run: number;
  readonly receipts: readonly Receipt[];
  /** When the last node that heard the message heard it. */
  readonly lastMs: number;
  readonly maxHop: number;
}

export function spreadRuns(data: RecordedData): SpreadRun[] {
  const runs = new Map<string, Receipt[]>();
  for (const [kase, n, run, node, kind, ms, value] of data.rows) {
    if (kase !== "spread" || kind !== "received") continue;
    const key = `${n}/${run}`;
    runs.set(key, [...(runs.get(key) ?? []), { node, ms, hop: Number(value) }]);
  }
  return [...runs].map(([key, receipts]) => {
    const [n = 0, run = 0] = key.split("/").map(Number);
    const sorted = [...receipts].sort((a, b) => a.ms - b.ms);
    return {
      n,
      run,
      receipts: sorted,
      lastMs: sorted.at(-1)?.ms ?? 0,
      maxHop: Math.max(...sorted.map((item) => item.hop)),
    };
  });
}

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

/** Per cluster size: median time to the last receipt over the runs, and the largest hop. */
export function spreadSummary(data: RecordedData) {
  const runs = spreadRuns(data);
  return SIZES.map((n) => {
    const own = runs.filter((run) => run.n === n);
    return {
      n,
      medianLastMs: median(own.map((run) => run.lastMs)),
      maxHop: Math.max(...own.map((run) => run.maxHop)),
      runs: own.length,
      /** Runs in which some node never heard the message. */
      missed: own.filter((run) => run.receipts.length < n).length,
    };
  });
}

/* ---------- Detection of a node that shut down ---------- */

export interface DetectRun {
  readonly n: number;
  /** First member that suspected the shut-down node. */
  readonly firstSuspectMs: number;
  /** First member that declared it dead (suspicion timeout reached). */
  readonly declaredMs: number;
  /** When the last live member learned it is dead. */
  readonly allKnowMs: number;
  /** Members that learned it is dead (n - 1 when every live member did). */
  readonly knew: number;
  /** memberlist's minimum suspicion timeout for this cluster size. */
  readonly timeoutMs: number;
}

export function detectRuns(data: RecordedData): DetectRun[] {
  return SIZES.map((n) => {
    const own = data.rows.filter((row) => row[0] === "detect" && row[1] === n);
    const times = (kind: string) => own.filter((row) => row[4] === kind).map((row) => row[5]);
    const dead = times("dead");
    return {
      n,
      firstSuspectMs: Math.min(...times("suspect")),
      declaredMs: Math.min(...times("marked-failed")),
      allKnowMs: Math.max(...dead),
      knew: dead.length,
      timeoutMs: suspicionTimeoutMs(LAN.SuspicionMult, n, LAN.ProbeIntervalMs),
    };
  });
}

/* ---------- Packet loss with and without indirect probes ---------- */

export interface LossyRun {
  readonly loss: number;
  readonly indirect: number;
  readonly n: number;
  readonly suspicions: number;
  readonly refutations: number;
  /** Distinct live nodes some member declared dead. */
  readonly declaredDead: readonly string[];
  /** Sum over members of the members each one saw right after the loss stopped. */
  readonly membersSeen: number;
}

export const LOSSY_CASES = [
  { loss: 10, indirect: 0 },
  { loss: 10, indirect: 3 },
  { loss: 25, indirect: 0 },
  { loss: 25, indirect: 3 },
] as const;

export function lossyRuns(data: RecordedData): LossyRun[] {
  return LOSSY_CASES.map(({ loss, indirect }) => {
    const own = data.rows.filter((row) => row[0] === `lossy-${loss}-k${indirect}`);
    const count = (kind: string) => own.filter((row) => row[4] === kind).length;
    return {
      loss,
      indirect,
      n: own[0]?.[1] ?? 0,
      suspicions: count("suspect"),
      refutations: count("refute"),
      declaredDead: [
        ...new Set(own.filter((row) => row[4] === "marked-failed").map((row) => row[6])),
      ],
      membersSeen: Number(own.find((row) => row[4] === "members-seen")?.[6] ?? 0),
    };
  });
}

/* ---------- All-to-all heartbeats (arithmetic) ---------- */

export const allToAll = (n: number) => ({ n, messages: allToAllMessages(n), perMember: n - 1 });

/* ---------- Scenes ---------- */

export type SceneId = "all-to-all" | "spread" | "probe" | "suspicion";
export const SCENE_IDS: readonly SceneId[] = ["all-to-all", "spread", "probe", "suspicion"];

/** The spread scene replays this recorded run. */
export const SPREAD_SCENE = { n: 32, run: 1 } as const;

export type Outcome = "quadratic" | "reached-all" | "fewer-suspicions" | "slower-with-size";

/** How each scene ends, as its chapter tells it, checked against the recorded runs. */
export function outcomeOf(data: RecordedData, scene: SceneId): Outcome | null {
  switch (scene) {
    case "all-to-all":
      return allToAll(128).messages / allToAll(8).messages > 16 ? "quadratic" : null;
    case "spread": {
      const run = spreadRuns(data).find(
        (item) => item.n === SPREAD_SCENE.n && item.run === SPREAD_SCENE.run,
      );
      return run?.receipts.length === SPREAD_SCENE.n ? "reached-all" : null;
    }
    case "probe": {
      const runs = lossyRuns(data);
      const fewer = [10, 25].every((loss) => {
        const without = runs.find((run) => run.loss === loss && run.indirect === 0);
        const withProbes = runs.find((run) => run.loss === loss && run.indirect === 3);
        return (withProbes?.suspicions ?? Infinity) < (without?.suspicions ?? 0);
      });
      return fewer ? "fewer-suspicions" : null;
    }
    case "suspicion": {
      const runs = detectRuns(data);
      const growing = runs.every(
        (run, index) => index === 0 || run.declaredMs > (runs[index - 1]?.declaredMs ?? 0),
      );
      return growing ? "slower-with-size" : null;
    }
  }
}

/** The card loops this recorded broadcast. */
export const THUMBNAIL_SCENARIO = {
  n: 16,
  run: 2,
  from: -150,
  to: 550,
  slow: 4,
  hold: 1_400,
} as const satisfies {
  n: number;
  run: number;
  from: number;
  to: number;
  slow: number;
  hold: number;
};
