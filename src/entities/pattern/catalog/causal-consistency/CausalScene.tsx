import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/causal-consistency/copy";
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
} from "@/entities/pattern/catalog/causal-consistency/simulation";
import {
  captionText,
  chipState,
  chipTone,
  FORUM_WRITE,
  keysOf,
  outcomeOf,
  readText,
  readTone,
} from "@/entities/pattern/catalog/causal-consistency/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { FAINT, INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 238;
const BOX = { w: 108, h: 56 } as const;
/** r1 and r2 on top, r3 below between them. */
export const CENTER: Record<ReplicaName, Point> = { r1: [64, 54], r2: [288, 54], r3: [176, 142] };

/** The wire between two replicas, from box edge to box edge. */
export function wire(from: ReplicaName, to: ReplicaName): readonly Point[] {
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

/** Where each client's last read is written: under r1 and r2, beside r3. */
const READ_AT: Record<ReplicaName, { x: number; y: number; anchor: "start" | "middle" | "end" }> = {
  r1: { x: 12, y: 96, anchor: "start" },
  r2: { x: 340, y: 96, anchor: "end" },
  r3: { x: 176, y: 184, anchor: "middle" },
};

/**
 * One fixed run of the causal store, looping like a card thumbnail: three replicas, writes
 * travelling between them, and in each replica box the keys it has applied (solid), holds back
 * for a missing dependency (amber, dashed) or lacks (grey, dashed). Each client's last read is
 * written next to its replica, red when it saw a write without what that write depends on.
 */
export function CausalScene({ params }: { readonly params: Params }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => run(params), [params]);
  const time = useLoopTime(trace.endsAt + HOLD_MS, trace.endsAt);
  const now = Math.min(time, trace.endsAt);
  const ended = time >= trace.endsAt;
  const state = stateAt(trace, now);
  const keys = keysOf(trace);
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
          key={`${message.id}-${message.to}`}
          points={wire(message.from, message.to)}
          t={message.t}
          r={5}
          tone="on"
        />
      ))}

      {REPLICAS.map((replica) => {
        const [x, y] = CENTER[replica];
        const view = state.replicas[replica];
        const client = CLIENTS.find((name) => HOME[name] === replica)!;
        const chipW = keys.length === 1 ? 84 : 50;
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
              y={y - 15}
              anchor="start"
              size={11}
              weight={700}
              mono
              tone="on"
            >
              {replica}
            </Label>
            <Label x={x + BOX.w / 2 - 8} y={y - 15} anchor="end" size={10}>
              {copy.clients[client]}
            </Label>
            {keys.map((key, index) => {
              const chip = chipState(view, key, (name) => FORUM_WRITE[name] ?? "");
              const tone = chipTone(chip);
              const cx = x - ((keys.length - 1) * (chipW + 4)) / 2 + index * (chipW + 4);
              const text =
                key === "title"
                  ? `${copy.keys.title} ${chip.kind === "applied" ? chip.value : "-"}`
                  : copy.keys[key];
              return (
                <g key={key}>
                  <rect
                    x={cx - chipW / 2}
                    y={y + 1}
                    width={chipW}
                    height={18}
                    rx={4}
                    fill={tone === "block" ? STATE.block.soft : PAPER}
                    stroke={tone === "block" ? STATE.block.strong : tone === "on" ? INK : WIRE}
                    strokeWidth={1}
                    strokeDasharray={chip.kind === "applied" ? undefined : "3 2"}
                  />
                  <text
                    x={cx}
                    y={y + 10.5}
                    fontSize={10}
                    fontWeight={chip.kind === "applied" ? 650 : 400}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={tone === "block" ? STATE.block.ink : tone === "on" ? INK : FAINT}
                  >
                    {text}
                  </text>
                </g>
              );
            })}
            {state.reads
              .filter((read) => read.client === client)
              .map((read, index) => (
                <Label
                  key={read.at}
                  x={READ_AT[replica].x}
                  y={READ_AT[replica].y + index * 14}
                  anchor={READ_AT[replica].anchor}
                  size={10}
                  weight={650}
                  tone={readTone(read)}
                >
                  {`${(read.at / 1000).toFixed(1)}s ${readText(read, copy)}`}
                </Label>
              ))}
          </g>
        );
      })}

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
