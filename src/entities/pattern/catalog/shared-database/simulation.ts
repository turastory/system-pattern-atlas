/**
 * Fixed timelines for the shared-database scenes. Each scene is a list of beats; a beat sends one
 * request along a wire (or holds still) and may change the tone of nodes from then on. The
 * numbers the scenes print come from the recorded SQLite runs (recordedRuns.ts); the timelines
 * only order what those runs did.
 *
 * Thumbnail scenario (THUMBNAIL_SCENE):
 * - Three services read one shared database.
 * - The customer service renames a column.
 * - The order and billing services' next queries come back as errors and turn red.
 */
import type { Tone } from "@/shared/sim/palette";

export type SceneId = "shared" | "rename" | "typeChange" | "lock" | "perService" | "lint";
export type ServiceId = "customer" | "order" | "billing";
export type NodeId = ServiceId | "db" | "customersTable" | "ordersTable";

/** Wires: each service to the shared database, or in the per-service layout, to its own. */
export type WireId = `${ServiceId}-db` | "order-api" | "billing-api";

/** Words of a beat's caption; copy.ts turns them into text. */
export type CaptionKey =
  | "query"
  | "migrateRename"
  | "migrateType"
  | "noSuchColumn"
  | "wrongRows"
  | "holdLock"
  | "busy"
  | "apiCall"
  | "ownMigration"
  | "sameAnswer"
  | "lintRow";

export interface Beat {
  readonly wire?: WireId;
  /** The reply travels back from the database (or the API) to the caller. */
  readonly back?: boolean;
  readonly tone: Tone;
  readonly mark?: "x";
  readonly caption: CaptionKey;
  /** Node tones from this beat on. */
  readonly set?: Partial<Record<NodeId, Tone>>;
}

export const BEAT_MS = 700;
export const HOLD_MS = 2_200;

const ask = (service: ServiceId, caption: CaptionKey = "query"): Beat[] => [
  { wire: `${service}-db`, tone: "on", caption },
  { wire: `${service}-db`, back: true, tone: "on", caption },
];

export const SCENES: Record<SceneId, readonly Beat[]> = {
  shared: [...ask("customer"), ...ask("order"), ...ask("billing")],
  rename: [
    {
      wire: "customer-db",
      tone: "block",
      caption: "migrateRename",
      set: { customersTable: "block" },
    },
    ...ask("customer"),
    { wire: "order-db", tone: "on", caption: "query" },
    {
      wire: "order-db",
      back: true,
      tone: "fail",
      mark: "x",
      caption: "noSuchColumn",
      set: { order: "fail" },
    },
    { wire: "billing-db", tone: "on", caption: "query" },
    {
      wire: "billing-db",
      back: true,
      tone: "fail",
      mark: "x",
      caption: "noSuchColumn",
      set: { billing: "fail" },
    },
  ],
  typeChange: [
    {
      wire: "customer-db",
      tone: "block",
      caption: "migrateType",
      set: { customersTable: "block" },
    },
    { wire: "order-db", tone: "on", caption: "query" },
    { wire: "order-db", back: true, tone: "block", caption: "wrongRows", set: { order: "block" } },
    { wire: "billing-db", tone: "on", caption: "query" },
    {
      wire: "billing-db",
      back: true,
      tone: "block",
      caption: "wrongRows",
      set: { billing: "block" },
    },
  ],
  lock: [
    {
      wire: "customer-db",
      tone: "block",
      caption: "holdLock",
      set: { db: "block", customersTable: "block" },
    },
    { wire: "order-db", tone: "on", caption: "busy", set: { ordersTable: "probe" } },
    {
      wire: "order-db",
      back: true,
      tone: "fail",
      mark: "x",
      caption: "busy",
      set: { order: "fail" },
    },
    { wire: "order-db", tone: "on", caption: "busy" },
    { wire: "order-db", back: true, tone: "fail", mark: "x", caption: "busy" },
  ],
  perService: [
    {
      wire: "customer-db",
      tone: "block",
      caption: "ownMigration",
      set: { customersTable: "block" },
    },
    { wire: "order-api", tone: "on", caption: "apiCall" },
    { wire: "order-api", back: true, tone: "on", caption: "sameAnswer" },
    { wire: "billing-api", tone: "on", caption: "apiCall" },
    { wire: "billing-api", back: true, tone: "on", caption: "sameAnswer" },
    ...ask("order", "sameAnswer"),
  ],
  lint: [
    { tone: "on", caption: "lintRow" },
    { tone: "on", caption: "lintRow" },
    { tone: "on", caption: "lintRow" },
    { tone: "on", caption: "lintRow" },
    { tone: "on", caption: "lintRow" },
    { tone: "on", caption: "lintRow" },
    { tone: "on", caption: "lintRow" },
  ],
};

export interface Frame {
  readonly index: number;
  readonly beat: Beat;
  /** Share of the current beat played, 0 to 1. */
  readonly t: number;
  readonly ended: boolean;
  readonly tones: Partial<Record<NodeId, Tone>>;
}

export const playMs = (scene: SceneId) => SCENES[scene].length * BEAT_MS;
export const periodMs = (scene: SceneId) => playMs(scene) + HOLD_MS;

/** The scene at `ms` from its start; past the last beat it holds the end. */
export function frameAt(scene: SceneId, ms: number): Frame {
  const beats = SCENES[scene];
  const ended = ms >= playMs(scene);
  const index = ended ? beats.length - 1 : Math.max(0, Math.floor(ms / BEAT_MS));
  const tones: Partial<Record<NodeId, Tone>> = {};
  for (const beat of beats.slice(0, index + 1)) Object.assign(tones, beat.set);
  return {
    index,
    beat: beats[index]!,
    t: ended ? 1 : (ms - index * BEAT_MS) / BEAT_MS,
    ended,
    tones,
  };
}

/** The per-service layout gives each service its own database. */
export const isPerService = (scene: SceneId) => scene === "perService";

export const THUMBNAIL_SCENE: SceneId = "rename";
export const THUMBNAIL_SCENARIO = {
  periodMs: periodMs(THUMBNAIL_SCENE),
  /** Reduced motion: the end, with both readers red. */
  stillAtMs: playMs(THUMBNAIL_SCENE),
};
