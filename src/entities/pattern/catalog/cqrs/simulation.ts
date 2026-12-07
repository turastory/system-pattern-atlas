import {
  placeOrderInline,
  project,
  ReadModel,
  WriteModel,
  type OrderLine,
} from "@/snippets/cqrs/cqrs";

/*
 * Thumbnail scenario (the "async" scene below):
 * - Start: three orders, all projected into the read model.
 * - Event: a fourth order is written; a query right after it misses; the projector catches up.
 * - Notice: the read model lags the write model until the projector applies the event.
 */

/**
 * Fixed runs of the page's TypeScript example (snippets/cqrs/cqrs.ts), one frame per step:
 * a command, a query, a projector pass. The join scene counts rows over a small fixed data set
 * shaped like the recorded write schema (orders, order_lines, products).
 */

export type SceneId = "join" | "inline" | "async" | "wait" | "rebuild";

export type Table = "orders" | "order_lines" | "products";

export type Caption =
  | { readonly kind: "start" }
  | { readonly kind: "join"; readonly table: Table; readonly rows: number }
  | { readonly kind: "group"; readonly rows: number }
  | { readonly kind: "command"; readonly position: number; readonly inline: boolean }
  | { readonly kind: "query"; readonly visible: boolean; readonly orders: number }
  | { readonly kind: "wait"; readonly position: number; readonly checkpoint: number }
  | { readonly kind: "project"; readonly checkpoint: number; readonly applied: number }
  | { readonly kind: "reset" };

export interface Frame {
  readonly caption: Caption;
  /** Orders in the write model. */
  readonly orders: number;
  /** Events in the log (its last position). */
  readonly log: number;
  readonly checkpoint: number;
  /** Rows in the read model. */
  readonly readRows: number;
  /** What moves in this frame. */
  readonly active: "command" | "query" | "projector" | "join" | null;
  /** The join scene's tables read so far. */
  readonly joined: readonly Table[];
  readonly rowsTouched: number;
}

export interface Run {
  readonly scene: SceneId;
  readonly frames: readonly Frame[];
}

export const CUSTOMER = 7;
const LINES: readonly OrderLine[] = [
  { productId: 2, productName: "product-0002", quantity: 1, unitPrice: 1_074 },
  { productId: 7, productName: "product-0007", quantity: 2, unitPrice: 1_259 },
];

/** Three orders of the customer, already projected: every scene but the join starts here. */
function seeded(orders = 3) {
  const write = new WriteModel();
  const read = new ReadModel();
  for (let i = 0; i < orders; i++) write.placeOrder(CUSTOMER, LINES, i);
  project(write, read, 100);
  return { write, read };
}

const view = (
  write: WriteModel,
  read: ReadModel,
  caption: Caption,
  active: Frame["active"],
): Frame => ({
  caption,
  orders: write.lastPosition,
  log: write.lastPosition,
  checkpoint: read.checkpoint,
  readRows: read.size,
  active,
  joined: [],
  rowsTouched: 0,
});

function joinScene(): Frame[] {
  // The customer's orders, their lines and the lines' products, as the write schema keeps them.
  const orders = 3;
  const lines = orders * LINES.length;
  const base = {
    orders,
    log: 0,
    checkpoint: 0,
    readRows: 0,
    active: "join" as const,
  };
  return [
    { ...base, active: null, caption: { kind: "start" }, joined: [], rowsTouched: 0 },
    {
      ...base,
      caption: { kind: "join", table: "orders", rows: orders },
      joined: ["orders"],
      rowsTouched: orders,
    },
    {
      ...base,
      caption: { kind: "join", table: "order_lines", rows: lines },
      joined: ["orders", "order_lines"],
      rowsTouched: orders + lines,
    },
    {
      ...base,
      caption: { kind: "join", table: "products", rows: lines },
      joined: ["orders", "order_lines", "products"],
      rowsTouched: orders + 2 * lines,
    },
    {
      ...base,
      active: "query",
      caption: { kind: "group", rows: orders },
      joined: ["orders", "order_lines", "products"],
      rowsTouched: orders + 2 * lines,
    },
  ];
}

function inlineScene(): Frame[] {
  const { write, read } = seeded();
  const frames = [view(write, read, { kind: "start" }, null)];
  const { position } = placeOrderInline(write, read, CUSTOMER, LINES, 10);
  frames.push(view(write, read, { kind: "command", position, inline: true }, "command"));
  const seen = read.myOrders(CUSTOMER).length;
  frames.push(view(write, read, { kind: "query", visible: seen === 4, orders: seen }, "query"));
  return frames;
}

function asyncScene(): Frame[] {
  const { write, read } = seeded();
  const frames = [view(write, read, { kind: "start" }, null)];
  const { orderId, position } = write.placeOrder(CUSTOMER, LINES, 10);
  frames.push(view(write, read, { kind: "command", position, inline: false }, "command"));
  const query = () =>
    view(
      write,
      read,
      { kind: "query", visible: read.has(orderId), orders: read.myOrders(CUSTOMER).length },
      "query",
    );
  frames.push(query());
  const before = read.checkpoint;
  project(write, read, 500);
  frames.push(
    view(
      write,
      read,
      { kind: "project", checkpoint: read.checkpoint, applied: read.checkpoint - before },
      "projector",
    ),
  );
  frames.push(query());
  return frames;
}

function waitScene(): Frame[] {
  const { write, read } = seeded();
  const frames = [view(write, read, { kind: "start" }, null)];
  const { orderId, position } = write.placeOrder(CUSTOMER, LINES, 10);
  frames.push(view(write, read, { kind: "command", position, inline: false }, "command"));
  frames.push(view(write, read, { kind: "wait", position, checkpoint: read.checkpoint }, "query"));
  const before = read.checkpoint;
  project(write, read, 500);
  frames.push(
    view(
      write,
      read,
      { kind: "project", checkpoint: read.checkpoint, applied: read.checkpoint - before },
      "projector",
    ),
  );
  frames.push(
    view(
      write,
      read,
      { kind: "query", visible: read.has(orderId), orders: read.myOrders(CUSTOMER).length },
      "query",
    ),
  );
  return frames;
}

export const REBUILD_BATCH = 3;

function rebuildScene(): Frame[] {
  const { write, read } = seeded(8);
  const frames = [view(write, read, { kind: "start" }, null)];
  read.reset();
  frames.push(view(write, read, { kind: "reset" }, null));
  while (read.checkpoint < write.lastPosition) {
    const before = read.checkpoint;
    project(write, read, REBUILD_BATCH);
    frames.push(
      view(
        write,
        read,
        { kind: "project", checkpoint: read.checkpoint, applied: read.checkpoint - before },
        "projector",
      ),
    );
  }
  return frames;
}

const BUILD: Record<SceneId, () => Frame[]> = {
  join: joinScene,
  inline: inlineScene,
  async: asyncScene,
  wait: waitScene,
  rebuild: rebuildScene,
};

export const SCENES = Object.keys(BUILD) as SceneId[];

export function simulate(scene: SceneId): Run {
  return { scene, frames: BUILD[scene]() };
}

/* ---------- Reading a run ---------- */

export const lastFrame = (run: Run): Frame => {
  const frame = run.frames.at(-1);
  if (!frame) throw new Error(`${run.scene} has no frames`);
  return frame;
};

/** The queries of a run, in order: whether each saw the new order. */
export const queries = (run: Run): boolean[] =>
  run.frames.flatMap((frame) => (frame.caption.kind === "query" ? [frame.caption.visible] : []));

/** Projector passes in a run. */
export const passes = (run: Run): number =>
  run.frames.filter((frame) => frame.caption.kind === "project").length;

export type Outcome = "three-tables" | "fresh" | "stale-then-fresh" | "waited" | "rebuilt";

/** How each scene ends, as its chapter tells it. */
export function outcomeOf(scene: SceneId, run: Run = simulate(scene)): Outcome | "unexpected" {
  const end = lastFrame(run);
  const seen = queries(run);
  switch (scene) {
    case "join":
      return end.joined.length === 3 ? "three-tables" : "unexpected";
    case "inline":
      return seen.length === 1 && seen[0] === true && passes(run) === 0 ? "fresh" : "unexpected";
    case "async":
      return seen.join() === "false,true" ? "stale-then-fresh" : "unexpected";
    case "wait":
      return seen.join() === "true" && run.frames.some((frame) => frame.caption.kind === "wait")
        ? "waited"
        : "unexpected";
    case "rebuild":
      return end.readRows === end.log && end.checkpoint === end.log ? "rebuilt" : "unexpected";
  }
}

export const THUMBNAIL_SCENE: SceneId = "async";
