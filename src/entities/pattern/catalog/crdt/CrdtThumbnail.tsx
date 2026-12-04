import { COPY } from "@/entities/pattern/catalog/crdt/copy";
import {
  inFlight,
  REPLICAS,
  run,
  stateAt,
  THUMBNAIL_PARAMS,
  THUMBNAIL_SCENARIO,
  type ReplicaName,
} from "@/entities/pattern/catalog/crdt/simulation";
import { rowsOf } from "@/entities/pattern/catalog/crdt/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { INK, PAPER, ROLE_FILL } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const TRACE = run(THUMBNAIL_PARAMS);
const CENTER: Record<ReplicaName, Point> = { r1: [36, 28], r2: [140, 28], r3: [88, 82] };
const BOX = { w: 64, h: 36 } as const;

function wire(from: ReplicaName, to: ReplicaName): readonly Point[] {
  const [a, b] = [CENTER[from], CENTER[to]];
  const edge = (p: Point, q: Point): Point => {
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const scale = Math.min(BOX.w / 2 / Math.abs(dx || 1e-9), BOX.h / 2 / Math.abs(dy || 1e-9));
    return [p[0] + dx * scale, p[1] + dy * scale];
  };
  return [edge(a, b), edge(b, a)];
}

/**
 * The card loop: every replica holds {milk}; Bob's add of eggs and Alice's remove of milk travel
 * between the replicas, and each replica merges what it receives until all hold {eggs}.
 */
export function CrdtThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(time, TRACE.endsAt);
  const state = stateAt(TRACE, now);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(
            [
              ["r1", "r2"],
              ["r1", "r3"],
              ["r2", "r3"],
            ] as const
          ).map(([from, to]) => (
            <Lane
              key={`${from}-${to}`}
              points={wire(from, to)}
              tone="idle"
              weight={1}
              arrow={false}
            />
          ))}
          {inFlight(TRACE, now).map((message) => (
            <Packet
              key={`${message.id}-${message.to}-${message.copy}`}
              points={wire(message.from, message.to)}
              t={message.t}
              r={3.5}
            />
          ))}
          {REPLICAS.map((replica) => {
            const [x, y] = CENTER[replica];
            const row = rowsOf(state.replicas[replica], copy)[0]!;
            return (
              <g key={replica}>
                <rect
                  x={x - BOX.w / 2}
                  y={y - BOX.h / 2}
                  width={BOX.w}
                  height={BOX.h}
                  rx={5}
                  fill={ROLE_FILL.store}
                  stroke={INK}
                  strokeWidth={1}
                />
                <Label x={x} y={y - 9} size={7} mono>
                  {replica}
                </Label>
                <rect
                  x={x - 27}
                  y={y - 3}
                  width={54}
                  height={14}
                  rx={3}
                  fill={PAPER}
                  stroke={INK}
                  strokeWidth={0.9}
                />
                <Label x={x} y={y + 4.5} size={7.5} weight={650} tone="on">
                  {row.text}
                </Label>
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
