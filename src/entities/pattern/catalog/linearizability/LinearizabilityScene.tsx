import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/linearizability/copy";
import {
  HISTORIES,
  phaseAt,
  runTimeAt,
  SCENE_TIMING,
  verdictOf,
  type HistoryId,
} from "@/entities/pattern/catalog/linearizability/simulation";
import {
  clampCenter,
  labelSides,
  opTone,
  spanLabel,
  textWidth,
  timeX,
} from "@/entities/pattern/catalog/linearizability/stage";
import { VERIFIED } from "@/entities/pattern/catalog/linearizability/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { FAINT, INK, STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 222;
const X0 = 50;
const X1 = 340;
const AXIS_Y = 182;
const LABEL_SIZE = 10;
const LANE_Y: Record<number, readonly number[]> = { 2: [62, 128], 3: [52, 100, 148] };

/** The stale-read counts the PostgreSQL scenes show next to their one recorded iteration. */
const LOOP_OF: Partial<Record<HistoryId, keyof typeof VERIFIED.loops>> = {
  replica: "async-batch",
  remoteApply: "remote-apply-batch",
};

/**
 * One history on one register, replayed left to right like the card thumbnail: each operation
 * is a bar from invocation to response on its client's lane. When the run ends, the bars show
 * the checker's verdict: dots where each op takes effect if the history is linearizable, a red
 * bar for a read that missed a write that had already finished.
 */
export function LinearizabilityScene({ history: id }: { readonly history: HistoryId }) {
  const copy = COPY[useLocale()];
  const history = HISTORIES[id];
  const verdict = useMemo(() => verdictOf(history), [history]);
  const sides = useMemo(() => labelSides(history), [history]);
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const now = runTimeAt(history, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const laneY = new Map(
    history.lanes.map((lane, index) => [lane, LANE_Y[history.lanes.length]![index]!]),
  );
  const x = (t: number) => timeX(history, t, X0, X1);
  const loop = LOOP_OF[id] ? VERIFIED.loops[LOOP_OF[id]] : undefined;
  const outcomeTone = !verdict.linearizable
    ? "fail"
    : history.ops.some((op) => op.failed)
      ? "block"
      : "on";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>

      {history.bands.map((band) => {
        const y = laneY.get(band.lane)!;
        return (
          <g key={band.lane}>
            <rect
              x={x(band.from)}
              y={y - 10}
              width={x(band.to) - x(band.from)}
              height={20}
              fill={STATE.block.soft}
              stroke={STATE.block.strong}
              strokeWidth={0.8}
              strokeDasharray="3 2"
            />
            <Label x={X1 - 4} y={y + 19} anchor="end" size={9} tone="block">
              {copy.cutOff}
            </Label>
          </g>
        );
      })}

      {history.lanes.map((lane) => (
        <TxLane
          key={lane}
          x={8}
          y={laneY.get(lane)!}
          w={X1 - 8}
          label={lane}
          chipWidth={34}
          fontSize={11}
        />
      ))}

      {history.ops.map((op) => {
        const phase = phaseAt(op, now);
        if (phase === "pending") return null;
        const y = laneY.get(op.lane)!;
        const from = x(op.invokedAt);
        const to = Math.max(from + 2, x(Math.min(now, op.respondedAt)));
        const tone = opTone(op, phase, verdict);
        const color = toneColor(tone);
        const text =
          op.kind === "read" && phase === "done" ? copy.read(op.label, op.value) : op.label;
        const width = textWidth(text, LABEL_SIZE);
        const side = sides.get(op.id);
        const point = ended ? verdict.points.get(op.id) : undefined;
        const showNode =
          op.node !== op.lane && history.source === "postgresql" && id !== "serializable";
        return (
          <g key={op.id}>
            <rect
              x={from}
              y={y - 6}
              width={to - from}
              height={12}
              rx={3}
              fill={tone === "fail" || tone === "block" ? STATE[tone].soft : "white"}
              stroke={color}
              strokeWidth={phase === "running" ? 1.8 : 1.3}
            />
            {point !== undefined ? <circle cx={x(point)} cy={y} r={3.2} fill={INK} /> : null}
            <Label
              x={clampCenter((from + to) / 2, width, X0 - 6, WIDTH - 6)}
              y={side === "above" ? y - 17 : y + 17}
              size={LABEL_SIZE}
              mono
              weight={phase === "done" && op.kind === "read" ? 650 : 500}
              tone={tone === "idle" ? "idle" : tone}
            >
              {text}
            </Label>
            {showNode ? (
              <Label
                x={clampCenter((from + to) / 2, textWidth(op.node, 9), X0 - 6, WIDTH - 6)}
                y={side === "above" ? y + 16 : y - 16}
                size={9}
              >
                {op.node}
              </Label>
            ) : null}
          </g>
        );
      })}

      {!ended ? (
        <line
          x1={x(now)}
          x2={x(now)}
          y1={AXIS_Y - 6}
          y2={AXIS_Y}
          stroke={FAINT}
          strokeWidth={1.6}
        />
      ) : null}
      <line x1={X0} x2={X1} y1={AXIS_Y} y2={AXIS_Y} stroke={WIRE} strokeWidth={1} />
      <Label x={X0} y={AXIS_Y + 12} size={9} mono>
        0
      </Label>
      <Label x={X1} y={AXIS_Y + 12} anchor="end" size={9} mono>
        {copy.span(spanLabel(history))}
      </Label>

      {loop ? (
        <Label
          x={8}
          y={210}
          anchor="start"
          size={11}
          weight={650}
          mono
          tone={loop.stale > 0 ? "fail" : "on"}
        >
          {copy.stale(loop.stale, loop.iterations)}
        </Label>
      ) : null}
      {ended ? (
        <Label x={WIDTH - 8} y={210} anchor="end" size={11.5} weight={700} tone={outcomeTone}>
          {copy.outcome[id]}
        </Label>
      ) : null}
    </Diagram>
  );
}
