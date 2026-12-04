import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/crdt/copy";
import {
  CLIENTS,
  HOLD_MS,
  HOME,
  inFlight,
  REPLICAS,
  run,
  stateAt,
  type Params,
  type ReplicaName,
} from "@/entities/pattern/catalog/crdt/simulation";
import { captionText, outcomeOf, readText, rowsOf } from "@/entities/pattern/catalog/crdt/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { FAINT, INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 238;
const BOX = { w: 112, h: 66 } as const;
const ROW = { w: 96, h: 16 } as const;
/** r1 and r2 on top, r3 below between them. */
const CENTER: Record<ReplicaName, Point> = { r1: [64, 56], r2: [288, 56], r3: [176, 150] };

/** The wire between two replicas, from box edge to box edge. */
function wire(from: ReplicaName, to: ReplicaName): readonly Point[] {
  const [a, b] = [CENTER[from], CENTER[to]];
  const edge = (p: Point, q: Point): Point => {
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const scale = Math.min(BOX.w / 2 / Math.abs(dx || 1e-9), BOX.h / 2 / Math.abs(dy || 1e-9));
    // Stop a packet's radius short of the box, so packets never sit on the box's labels.
    const gap = 7 / Math.hypot(dx, dy);
    return [p[0] + dx * (scale + gap), p[1] + dy * (scale + gap)];
  };
  return [edge(a, b), edge(b, a)];
}

/**
 * One fixed run of three replicas that merge each other's states, looping like a card thumbnail:
 * states travel between the replicas, and each box shows what the replica holds (amber rows are
 * siblings, dashed rows metadata). Carol's read is written under r3.
 */
export function CrdtScene({ params }: { readonly params: Params }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => run(params), [params]);
  const time = useLoopTime(trace.endsAt + HOLD_MS, trace.endsAt);
  const now = Math.min(time, trace.endsAt);
  const ended = time >= trace.endsAt;
  const state = stateAt(trace, now);
  const outcome = outcomeOf(trace, state, copy);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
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
          weight={1.2}
          arrow={false}
        />
      ))}
      {inFlight(trace, now).map((message) => (
        <Packet
          key={`${message.id}-${message.to}-${message.copy}`}
          points={wire(message.from, message.to)}
          t={message.t}
          r={5}
          tone="on"
        />
      ))}

      {REPLICAS.map((replica) => {
        const [x, y] = CENTER[replica];
        const client = CLIENTS.find((name) => HOME[name] === replica)!;
        return (
          <g key={replica}>
            <rect
              x={x - BOX.w / 2}
              y={y - BOX.h / 2}
              width={BOX.w}
              height={BOX.h}
              rx={8}
              fill={ROLE_FILL.store}
              stroke={INK}
              strokeWidth={1.3}
            />
            <Label
              x={x - BOX.w / 2 + 8}
              y={y - 21}
              anchor="start"
              size={11}
              weight={700}
              mono
              tone="on"
            >
              {replica}
            </Label>
            <Label x={x + BOX.w / 2 - 8} y={y - 21} anchor="end" size={10}>
              {client}
            </Label>
            {rowsOf(state.replicas[replica], copy).map((row, index) => {
              const top = y - 11 + index * 19;
              return (
                <g key={index}>
                  <rect
                    x={x - ROW.w / 2}
                    y={top}
                    width={ROW.w}
                    height={ROW.h}
                    rx={4}
                    fill={row.tone === "block" ? STATE.block.soft : PAPER}
                    stroke={row.tone === "block" ? STATE.block.strong : row.dashed ? WIRE : INK}
                    strokeWidth={1}
                    strokeDasharray={row.dashed ? "3 2" : undefined}
                  />
                  <text
                    x={x}
                    y={top + ROW.h / 2 + 0.5}
                    fontSize={10}
                    fontWeight={row.dashed ? 400 : 650}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={row.tone === "block" ? STATE.block.ink : row.dashed ? FAINT : INK}
                  >
                    {row.text}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}

      {state.reads.map((read) => (
        <Label
          key={read.at}
          x={CENTER.r3[0]}
          y={CENTER.r3[1] + BOX.h / 2 + 14}
          size={10}
          weight={650}
          tone={outcome.tone === "fail" ? "fail" : "on"}
        >
          {`${(read.at / 1000).toFixed(1)}s Carol ${readText(read, trace, copy)}`}
        </Label>
      ))}

      {ended ? (
        <Label x={WIDTH - 8} y={226} anchor="end" size={11.5} weight={700} tone={outcome.tone}>
          {outcome.text}
        </Label>
      ) : (
        <Label x={WIDTH - 8} y={226} anchor="end" size={10.5} tone="on">
          {captionText(state, copy)}
        </Label>
      )}
      <Label x={8} y={226} anchor="start" size={10} mono>
        {`${(now / 1000).toFixed(1)}s`}
      </Label>
    </Diagram>
  );
}
