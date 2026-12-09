/**
 * Fixed timelines for the distributed-monolith scenes. A beat sends requests along wires, or
 * marks services as changed (amber) or deploying (blue), and may move a service's model or
 * contract version. The counters the scenes print come from the seeded model's recorded run
 * (recordedRuns.ts); the timelines draw one change or one request of that model.
 *
 * Thumbnail scenario (THUMBNAIL_SCENE):
 * - Five services, each compiling the same shared order model.
 * - Payment changes one field of the model.
 * - All five turn amber, then deploy at the same moment and move to v2 together.
 */
import type { Tone } from "@/shared/sim/palette";

export type SceneId = "split" | "lockstep" | "chain" | "bounded" | "async" | "contract";
export type ServiceId = "order" | "payment" | "inventory" | "shipping" | "notify";
export type NodeId = ServiceId | "queue";
export type WireId =
  `order-${Exclude<ServiceId, "order">}` | "order-queue" | "queue-shipping" | "queue-notify";

export const SERVICES: readonly ServiceId[] = [
  "order",
  "payment",
  "inventory",
  "shipping",
  "notify",
];
export const DOWNSTREAM = ["payment", "inventory", "shipping", "notify"] as const;

/** Words of a beat's caption; copy.ts turns them into text. */
export type CaptionKey =
  | "request"
  | "allAnswered"
  | "internalChange"
  | "deployOne"
  | "fieldChange"
  | "rebuildAll"
  | "deployAll"
  | "notifyDown"
  | "orderFailed"
  | "expand"
  | "readerMoves"
  | "contractStep"
  | "eventQueued"
  | "orderAccepted"
  | "checkRename"
  | "checkExpand";

export interface Send {
  readonly wire: WireId;
  readonly back?: boolean;
  readonly tone: Tone;
  readonly mark?: "x";
}

export interface Beat {
  readonly sends?: readonly Send[];
  readonly caption: CaptionKey;
  /** Node tones from this beat on; null clears a tone. */
  readonly set?: Partial<Record<NodeId, Tone | null>>;
  /** Version chips from this beat on. */
  readonly versions?: Partial<Record<ServiceId, string>>;
}

export const BEAT_MS = 900;
export const HOLD_MS = 2_400;

const out = (wires: readonly WireId[], tone: Tone = "on"): Send[] =>
  wires.map((wire) => ({ wire, tone }));
const back = (wires: readonly WireId[], tone: Tone = "on"): Send[] =>
  wires.map((wire) => ({ wire, back: true, tone }));
const ALL_SYNC: readonly WireId[] = [
  "order-payment",
  "order-inventory",
  "order-shipping",
  "order-notify",
];
const all = (tone: Tone | null) =>
  Object.fromEntries(SERVICES.map((service) => [service, tone])) as Record<ServiceId, Tone | null>;
const v = (version: string) =>
  Object.fromEntries(SERVICES.map((service) => [service, version])) as Record<ServiceId, string>;

export const SCENES: Record<SceneId, readonly Beat[]> = {
  split: [
    { sends: out(ALL_SYNC), caption: "request", versions: v("v1") },
    { sends: back(ALL_SYNC), caption: "allAnswered" },
    { caption: "internalChange", set: { payment: "block" } },
    { caption: "deployOne", set: { payment: "probe" } },
    { caption: "deployOne", set: { payment: null } },
  ],
  lockstep: [
    { caption: "fieldChange", set: { payment: "block" }, versions: v("v1") },
    { caption: "rebuildAll", set: all("block") },
    { caption: "deployAll", set: all("probe"), versions: v("v2") },
    { caption: "deployAll", set: all(null) },
  ],
  chain: [
    { caption: "notifyDown", set: { notify: "fail" } },
    { sends: out(ALL_SYNC), caption: "request" },
    {
      sends: [
        ...back(["order-payment", "order-inventory", "order-shipping"]),
        { wire: "order-notify", back: true, tone: "fail", mark: "x" },
      ],
      caption: "orderFailed",
      set: { order: "fail" },
    },
    { caption: "orderFailed" },
  ],
  bounded: [
    { caption: "expand", set: { payment: "probe" }, versions: { ...v("v1"), payment: "v1+v2" } },
    { caption: "readerMoves", set: { payment: null, order: "probe" }, versions: { order: "v2" } },
    {
      caption: "contractStep",
      set: { order: null, payment: "probe" },
      versions: { payment: "v2" },
    },
    { caption: "contractStep", set: { payment: null } },
  ],
  async: [
    { caption: "notifyDown", set: { notify: "fail" } },
    { sends: out(["order-payment", "order-inventory", "order-queue"]), caption: "request" },
    {
      sends: [
        ...back(["order-payment", "order-inventory"]),
        { wire: "queue-shipping", tone: "on" },
        { wire: "queue-notify", tone: "fail", mark: "x" },
      ],
      caption: "orderAccepted",
      set: { queue: "block" },
    },
    { caption: "eventQueued" },
  ],
  contract: [
    { caption: "checkRename", set: { payment: "block" } },
    { caption: "checkRename", set: { notify: "fail" } },
    { caption: "checkExpand", set: { notify: null, payment: "probe" } },
    { caption: "checkExpand" },
  ],
};

export interface Frame {
  readonly index: number;
  readonly beat: Beat;
  readonly t: number;
  readonly ended: boolean;
  readonly tones: Partial<Record<NodeId, Tone>>;
  readonly versions: Partial<Record<ServiceId, string>>;
}

export const playMs = (scene: SceneId) => SCENES[scene].length * BEAT_MS;
export const periodMs = (scene: SceneId) => playMs(scene) + HOLD_MS;

/** The scene at `ms` from its start; past the last beat it holds the end. */
export function frameAt(scene: SceneId, ms: number): Frame {
  const beats = SCENES[scene];
  const ended = ms >= playMs(scene);
  const index = ended ? beats.length - 1 : Math.max(0, Math.floor(ms / BEAT_MS));
  const tones: Partial<Record<NodeId, Tone>> = {};
  const versions: Partial<Record<ServiceId, string>> = {};
  for (const beat of beats.slice(0, index + 1)) {
    for (const [node, tone] of Object.entries(beat.set ?? {}) as [NodeId, Tone | null][]) {
      if (tone === null) delete tones[node];
      else tones[node] = tone;
    }
    Object.assign(versions, beat.versions);
  }
  return {
    index,
    beat: beats[index]!,
    t: ended ? 1 : (ms - index * BEAT_MS) / BEAT_MS,
    ended,
    tones,
    versions,
  };
}

/** The bounded layout draws the queue and keeps only payment and inventory synchronous. */
export const isBounded = (scene: SceneId) => scene === "bounded" || scene === "async";

export const THUMBNAIL_SCENE: SceneId = "lockstep";
export const THUMBNAIL_SCENARIO = {
  periodMs: periodMs(THUMBNAIL_SCENE),
  /** Reduced motion: every service deploying at once. */
  stillAtMs: 2 * BEAT_MS + BEAT_MS / 2,
};
