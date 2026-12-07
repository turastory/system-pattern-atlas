import { COPY } from "@/entities/pattern/catalog/cqrs/copy";
import {
  outcomeOf,
  simulate,
  type Frame,
  type SceneId,
  type Table,
} from "@/entities/pattern/catalog/cqrs/simulation";
import { frameAt, HOLD_MS, playMsOf } from "@/entities/pattern/catalog/cqrs/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { INK, PAPER, ROLE_FILL, STATE, type Role } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 250;
const CLIENT = { x: 8, y: 100, w: 76, h: 40 } as const;
const ORDERS = { x: 104, y: 40, w: 100, h: 40 } as const;
const LOG = { x: 222, y: 40, w: 122, h: 40 } as const;
const PROJECTOR = { x: 222, y: 104, w: 122, h: 36 } as const;
const READ = { x: 104, y: 160, w: 100, h: 40 } as const;
const TABLE_Y: Record<Table, number> = { orders: 40, order_lines: 100, products: 160 };

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
const left = (b: Box): Point => [b.x, b.y + b.h / 2];
const right = (b: Box): Point => [b.x + b.w, b.y + b.h / 2];
const top = (b: Box): Point => [b.x + b.w / 2, b.y];
const bottom = (b: Box): Point => [b.x + b.w / 2, b.y + b.h];

/** The projector's path: the log to the projector, then the projector to the read table. */
const PROJECT_LEGS: Point[][] = [
  [bottom(LOG), [PROJECTOR.x + PROJECTOR.w / 2, PROJECTOR.y - 6]],
  [
    [PROJECTOR.x + PROJECTOR.w / 2, PROJECTOR.y + PROJECTOR.h + 6],
    [PROJECTOR.x + PROJECTOR.w / 2, READ.y + 20],
    right(READ),
  ],
];

/** One chapter's scene: a fixed run of the CQRS model, one frame per step. */
export function CqrsScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const run = simulate(scene);
  const count = run.frames.length;
  const length = playMsOf(count);
  const time = useLoopTime(length + HOLD_MS, length);
  const { index, t } = frameAt(count, Math.min(time, length));
  const ended = time >= length;
  const frame = run.frames[index] ?? run.frames[0];
  const outcome = outcomeOf(scene, run);
  if (!frame) return null;
  const caption = frame.caption.kind === "start" ? copy.start[scene] : copy.caption(frame.caption);
  const stale = frame.caption.kind === "query" && !frame.caption.visible;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={10} y={10} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.setup[scene]}
      </Label>
      <NodeBox
        box={CLIENT}
        role="client"
        name={copy.client}
        detail={resultOf(frame, copy)}
        bad={stale}
      />
      {scene === "join" ? (
        <JoinTables frame={frame} copy={copy} />
      ) : (
        <Sides frame={frame} copy={copy} />
      )}
      {frame.active && !ended ? <Movement scene={scene} frame={frame} t={t} /> : null}
      {caption && !ended ? (
        <Label x={10} y={222} anchor="start" size={10.5} weight={600} tone="on">
          {caption}
        </Label>
      ) : null}
      {ended && outcome !== "unexpected" ? (
        <Label x={WIDTH - 8} y={240} anchor="end" size={12} weight={700} tone="on">
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

type Copy = (typeof COPY)[keyof typeof COPY];

function resultOf(frame: Frame, copy: Copy): string {
  if (frame.caption.kind === "query") return copy.seen(frame.caption.orders, frame.caption.visible);
  if (frame.caption.kind === "wait") return copy.waiting;
  if (frame.caption.kind === "group") return copy.rows(frame.caption.rows);
  return "";
}

function Sides({ frame, copy }: { readonly frame: Frame; readonly copy: Copy }) {
  const behind = frame.checkpoint < frame.log;
  return (
    <g>
      <Label x={ORDERS.x} y={ORDERS.y - 12} anchor="start" size={9} weight={600} tone="on">
        {copy.writeSide}
      </Label>
      <Label x={READ.x} y={READ.y - 12} anchor="start" size={9} weight={600} tone="on">
        {copy.readSide}
      </Label>
      <Lane
        points={[right(CLIENT), [94, CLIENT.y + 12], [94, ORDERS.y + 20], left(ORDERS)]}
        weight={1}
      />
      <Lane
        points={[right(CLIENT), [94, CLIENT.y + 28], [94, READ.y + 20], left(READ)]}
        weight={1}
      />
      <Lane points={[right(ORDERS), left(LOG)]} weight={1} />
      <Lane points={[bottom(LOG), top(PROJECTOR)]} weight={1} />
      <Lane
        points={[bottom(PROJECTOR), [PROJECTOR.x + PROJECTOR.w / 2, READ.y + 20], right(READ)]}
        weight={1}
      />
      <NodeBox
        box={ORDERS}
        role="store"
        name={copy.table.orders}
        detail={copy.orders(frame.orders)}
      />
      <g>
        <rect
          x={LOG.x}
          y={LOG.y}
          width={LOG.w}
          height={LOG.h}
          rx={7}
          fill={ROLE_FILL.queue}
          stroke={INK}
        />
        <Label x={LOG.x + LOG.w / 2} y={LOG.y + 11} size={9} weight={600} tone="on">
          {copy.log}
        </Label>
        {Array.from({ length: frame.log }, (_, i) => {
          const applied = i < frame.checkpoint;
          return (
            <g key={i}>
              <rect
                x={LOG.x + 8 + i * 13.5}
                y={LOG.y + 20}
                width={11}
                height={13}
                rx={2}
                fill={applied ? ROLE_FILL.service : PAPER}
                stroke={applied ? INK : STATE.block.strong}
                strokeWidth={applied ? 0.8 : 1.4}
              />
              <Label x={LOG.x + 13.5 + i * 13.5} y={LOG.y + 26.5} size={7.5} mono tone="on">
                {String(i + 1)}
              </Label>
            </g>
          );
        })}
      </g>
      <NodeBox
        box={PROJECTOR}
        role="worker"
        name={copy.projector}
        detail={copy.checkpoint(frame.checkpoint)}
        warn={behind}
      />
      <NodeBox
        box={READ}
        role="cache"
        name="order_summary"
        detail={copy.rows(frame.readRows)}
        warn={behind}
      />
    </g>
  );
}

function JoinTables({ frame, copy }: { readonly frame: Frame; readonly copy: Copy }) {
  const tables: Table[] = ["orders", "order_lines", "products"];
  return (
    <g>
      <Label x={ORDERS.x} y={ORDERS.y - 12} anchor="start" size={9} weight={600} tone="on">
        {copy.writeSide}
      </Label>
      <Lane
        points={[right(CLIENT), [94, CLIENT.y + 20], [94, ORDERS.y + 20], left(ORDERS)]}
        weight={1}
      />
      {tables.map((table, i) => {
        const y = TABLE_Y[table];
        const read = frame.joined.includes(table);
        return (
          <g key={table}>
            {i > 0 ? (
              <Lane
                points={[
                  [ORDERS.x + ORDERS.w / 2, (TABLE_Y[tables[i - 1] ?? "orders"] ?? 0) + 40],
                  [ORDERS.x + ORDERS.w / 2, y],
                ]}
                tone={read ? "on" : "idle"}
                weight={1}
              />
            ) : null}
            <rect
              x={ORDERS.x}
              y={y}
              width={ORDERS.w}
              height={40}
              rx={7}
              fill={ROLE_FILL.store}
              stroke={INK}
              strokeWidth={read ? 1.8 : 0.9}
            />
            <Label x={ORDERS.x + ORDERS.w / 2} y={y + 20} size={9.5} weight={600} tone="on">
              {copy.table[table]}
            </Label>
          </g>
        );
      })}
      <Label x={230} y={120} anchor="start" size={11} weight={700} mono tone="on">
        {copy.touched(frame.rowsTouched)}
      </Label>
    </g>
  );
}

function Movement({
  scene,
  frame,
  t,
}: {
  readonly scene: SceneId;
  readonly frame: Frame;
  readonly t: number;
}) {
  const kind = frame.caption.kind;
  let points: Point[] | null = null;
  let legs: Point[][] | null = null;
  if (scene === "join" && frame.joined.length > 0 && kind === "join") {
    const last = frame.joined.at(-1) ?? "orders";
    const y = TABLE_Y[last];
    points =
      last === "orders"
        ? [right(CLIENT), [94, CLIENT.y + 20], [94, y + 20], [ORDERS.x, y + 20]]
        : [
            [ORDERS.x + ORDERS.w / 2, y - 20],
            [ORDERS.x + ORDERS.w / 2, y],
          ];
  } else if (kind === "group") {
    points = [left(ORDERS), [94, ORDERS.y + 20], [94, CLIENT.y + 20], right(CLIENT)];
  } else if (kind === "command") {
    legs = [
      [right(CLIENT), [94, CLIENT.y + 12], [94, ORDERS.y + 20], left(ORDERS)],
      [right(ORDERS), left(LOG)],
    ];
    if (frame.checkpoint === frame.log) legs.push(...PROJECT_LEGS);
  } else if (kind === "query" || kind === "wait") {
    points = [right(CLIENT), [94, CLIENT.y + 28], [94, READ.y + 20], left(READ)];
  } else if (kind === "project") {
    legs = PROJECT_LEGS;
  }
  if (legs) {
    // One leg at a time, so the packet never crosses a box and its labels.
    const at = Math.min(0.999, Math.min(1, t * 1.3)) * legs.length;
    const leg = legs[Math.floor(at)];
    return leg ? <Packet points={leg} t={at - Math.floor(at)} r={4.5} /> : null;
  }
  if (!points) return null;
  const waiting = kind === "wait";
  const missed = kind === "query" && frame.caption.kind === "query" && !frame.caption.visible;
  return (
    <Packet
      points={points}
      t={waiting ? Math.min(t * 1.4, 0.92) : Math.min(1, t * 1.3)}
      tone={missed && t > 0.7 ? "block" : "on"}
      r={4.5}
    />
  );
}

function NodeBox({
  box,
  role,
  name,
  detail,
  bad = false,
  warn = false,
}: {
  readonly box: Box;
  readonly role: Role;
  readonly name: string;
  readonly detail: string;
  readonly bad?: boolean;
  readonly warn?: boolean;
}) {
  const stroke = bad || warn ? STATE.block.strong : INK;
  return (
    <g data-tone={bad || warn ? "block" : undefined}>
      <rect
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        rx={7}
        fill={ROLE_FILL[role]}
        stroke={stroke}
        strokeWidth={bad || warn ? 1.6 : 1}
      />
      <Label
        x={box.x + box.w / 2}
        y={box.y + box.h / 2 - (detail ? 7 : 0)}
        size={9.5}
        weight={600}
        tone="on"
      >
        {name}
      </Label>
      {detail ? (
        <Label
          x={box.x + box.w / 2}
          y={box.y + box.h / 2 + 8}
          size={8.5}
          mono
          tone={bad || warn ? "block" : "on"}
        >
          {detail}
        </Label>
      ) : null}
    </g>
  );
}
