import type { SceneRequest } from "@/entities/pattern/catalog/synchronous-chain/simulation";
import {
  nodeState,
  type NodeState,
  type Timeline,
} from "@/entities/pattern/catalog/synchronous-chain/stage";
import { FAINT, GRID, INK, PAPER, STATE, WIRE } from "@/shared/sim/palette";

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Where the client and every node of a request's shape sit, inside x0..x1 around y. */
export function layout(
  req: SceneRequest,
  x0: number,
  x1: number,
  y: number,
  spread: number,
): { client: Point; nodes: readonly Point[] } {
  const client = { x: x0, y };
  if (req.shape === "fanout") {
    const entry = { x: x0 + (x1 - x0) * 0.28, y };
    const branches = Array.from({ length: req.k - 1 }, (_, i) => ({
      x: x0 + (x1 - x0) * 0.62,
      y: y - spread + (2 * spread * i) / Math.max(1, req.k - 2),
    }));
    return { client, nodes: [entry, ...branches] };
  }
  if (req.shape === "async") {
    const step = (x1 - x0) / 8;
    const top = y - spread * 0.6;
    const consumers = Array.from({ length: req.k - 1 }, (_, i) => ({
      x: x0 + step * (i + 1.5),
      y: y + spread * 0.7,
    }));
    return {
      client: { x: x0, y: top },
      nodes: [{ x: x0 + step * 1.5, y: top }, { x: x0 + step * 3, y: top }, ...consumers],
    };
  }
  const step = (x1 - x0) / Math.max(1, req.k);
  return {
    client,
    nodes: Array.from({ length: req.k }, (_, i) => ({ x: x0 + step * (i + 1), y })),
  };
}

const FILL: Record<NodeState, string> = {
  idle: PAPER,
  busy: STATE.probe.soft,
  ok: GRID,
  slow: STATE.block.soft,
  fail: STATE.fail.soft,
};
const STROKE: Record<NodeState, string> = {
  idle: WIRE,
  busy: STATE.probe.strong,
  ok: INK,
  slow: STATE.block.strong,
  fail: STATE.fail.strong,
};

interface Props {
  readonly req: SceneRequest;
  readonly t: Timeline;
  /** Share of the play time drawn so far. */
  readonly p: number;
  readonly x0: number;
  readonly x1: number;
  readonly y: number;
  /** Half the height the fan-out column or the async rows take. */
  readonly spread: number;
  readonly w: number;
  readonly h: number;
  readonly fontSize: number;
  readonly labels: { readonly client: string; readonly broker: string };
}

/**
 * The part of the segment from a to b outside a box of half sizes (aw, ah) around a and (bw, bh)
 * around b, so an edge never runs under a node's label.
 */
function clip(a: Point, b: Point, aw: number, ah: number, bw: number, bh: number) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const leave = (hw: number, hh: number) =>
    Math.min(dx === 0 ? Infinity : hw / Math.abs(dx), dy === 0 ? Infinity : hh / Math.abs(dy));
  const t0 = leave(aw, ah);
  const t1 = 1 - leave(bw, bh);
  return { x1: a.x + dx * t0, y1: a.y + dy * t0, x2: a.x + dx * t1, y2: a.y + dy * t1 };
}

/** The client and the services of one request, coloured by what each is doing at share p. */
export function ChainDiagram({ req, t, p, x0, x1, y, spread, w, h, fontSize, labels }: Props) {
  const { client, nodes } = layout(req, x0, x1, y, spread);
  const parent = (i: number): Point => {
    if (req.shape === "fanout") return i === 0 ? client : nodes[0]!;
    if (req.shape === "async") return i <= 1 ? (i === 0 ? client : nodes[0]!) : nodes[1]!;
    return i === 0 ? client : nodes[i - 1]!;
  };
  const isReached = (i: number) => nodeState(t, i, p) !== "idle";
  const r = Math.max(h / 2, fontSize * 0.9);
  return (
    <g>
      {nodes.map((n, i) => {
        const from = parent(i);
        const half = from === client ? r : w / 2;
        const edge = clip(
          from,
          n,
          half + 1,
          (from === client ? r : h / 2) + 1,
          w / 2 + 1,
          h / 2 + 1,
        );
        return (
          <line
            key={`e${i}`}
            {...edge}
            stroke={isReached(i) ? INK : GRID}
            strokeWidth={isReached(i) ? 1.4 : 1}
          />
        );
      })}
      <circle cx={client.x} cy={client.y} r={r} fill={PAPER} stroke={INK} strokeWidth={1.4} />
      <text
        x={client.x}
        y={client.y}
        fontSize={fontSize}
        fontWeight={600}
        textAnchor="middle"
        dominantBaseline="central"
        fill={INK}
      >
        {labels.client}
      </text>
      {nodes.map((n, i) => {
        const state = nodeState(t, i, p);
        const isBroker = req.shape === "async" && i === 1;
        return (
          <g key={`n${i}`} data-state={state}>
            <rect
              x={n.x - w / 2}
              y={n.y - h / 2}
              width={w}
              height={h}
              rx={isBroker ? 2 : Math.min(5, h / 3)}
              fill={FILL[state]}
              stroke={STROKE[state]}
              strokeWidth={state === "idle" ? 1 : 1.4}
            />
            <text
              x={n.x}
              y={n.y}
              fontSize={fontSize}
              fontWeight={600}
              textAnchor="middle"
              dominantBaseline="central"
              fill={state === "idle" ? FAINT : INK}
            >
              {isBroker ? labels.broker : req.shape === "async" ? Math.max(1, i) : i + 1}
            </text>
          </g>
        );
      })}
    </g>
  );
}
