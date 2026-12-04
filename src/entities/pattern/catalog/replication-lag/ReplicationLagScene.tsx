import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/replication-lag/copy";
import { RECORDED } from "@/entities/pattern/catalog/replication-lag/recordedRuns";
import {
  outcomeOf,
  sceneSpec,
  sceneStateAt,
  SPEED,
  type SceneId,
} from "@/entities/pattern/catalog/replication-lag/simulation";
import {
  chartX,
  chartY,
  formatValue,
  linePath,
  timeTicks,
  type Chart,
} from "@/entities/pattern/catalog/replication-lag/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import { FAINT, GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
const CHART: Chart = { x: 40, y: 74, w: 296, h: 104 };
const PRIMARY_X = 60;
const REPLICA_X = 176;
const NODE_Y = 26;
const NW = 76;
const NH = 26;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_600;

/** Legend entries left to right, each placed after the previous label (mono 9 is about 5.6 wide a character). */
function legendOf(texts: readonly string[]): { text: string; x: number }[] {
  let x = CHART.x;
  return texts.map((text) => {
    const entry = { text, x };
    x += 14 + text.length * 5.6 + 14;
    return entry;
  });
}

/**
 * One recorded case, looping: the primary (or MySQL source) and the replica on top, and the
 * recorded lag samples drawn as lines underneath as time passes.
 */
export function ReplicationLagScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const spec = useMemo(() => sceneSpec(RECORDED, scene), [scene]);
  const length = spec.spanMs / SPEED[scene];
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const ms = Math.min(time, length) * SPEED[scene];
  const state = sceneStateAt(RECORDED, spec, ms);
  const [left, right] = copy.nodes[spec.engine];
  const replica = scene === "feedback" ? copy.feedbackNode : right;
  const main = state.lines[0];
  const lagging = main !== undefined && main.current !== null && main.current >= spec.max / 4;
  const caption = state.lastMark ? (copy.marks[state.lastMark.name] ?? "") : copy.captions[scene];
  const outcome = outcomeOf(RECORDED, scene);
  const outcomeTone =
    outcome === "query-canceled" || outcome === "lag-spike"
      ? "fail"
      : outcome === "dead-rows-kept"
        ? "block"
        : "on";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Lane
        points={[
          [PRIMARY_X + NW / 2, NODE_Y],
          [REPLICA_X - NW / 2, NODE_Y],
        ]}
        tone={lagging ? "fail" : "on"}
        weight={1.4}
        dashed
      />
      <Node
        x={PRIMARY_X}
        y={NODE_Y}
        w={NW}
        h={NH}
        radius={6}
        role="store"
        label={left}
        fontSize={11}
      />
      <Node
        x={REPLICA_X}
        y={NODE_Y}
        w={NW}
        h={NH}
        radius={6}
        role="store"
        label={replica}
        fontSize={11}
        {...(lagging ? { tone: "fail" as const } : {})}
      />
      {main ? (
        <Label
          x={342}
          y={NODE_Y}
          anchor="end"
          size={13}
          weight={700}
          tone={lagging ? "fail" : "on"}
          mono
        >
          {formatValue(main.current, spec.unit, spec.engine === "mysql")}
        </Label>
      ) : null}

      {legendOf(
        state.lines.map(({ line }) =>
          scene === "workers" ? copy.workers(line.label) : line.label,
        ),
      ).map(({ text, x }, index) => {
        const line = state.lines[index]!.line;
        return (
          <g key={line.key}>
            <rect x={x} y={52} width={10} height={3} fill={toneColor(line.tone)} />
            <Label x={x + 14} y={54} anchor="start" size={9} mono>
              {text}
            </Label>
          </g>
        );
      })}

      {[0, spec.max / 2, spec.max].map((tick) => (
        <g key={tick}>
          <line
            x1={CHART.x}
            x2={CHART.x + CHART.w}
            y1={chartY(CHART, spec, tick)}
            y2={chartY(CHART, spec, tick)}
            stroke={GRID}
            strokeWidth={tick === 0 ? 1 : 0.6}
          />
          <Label x={CHART.x - 4} y={chartY(CHART, spec, tick)} anchor="end" size={8} mono>
            {`${tick}${spec.unit}`}
          </Label>
        </g>
      ))}
      {spec.limit !== null ? (
        <g>
          <line
            x1={CHART.x}
            x2={CHART.x + CHART.w}
            y1={chartY(CHART, spec, spec.limit)}
            y2={chartY(CHART, spec, spec.limit)}
            stroke={toneColor("block")}
            strokeWidth={1}
            strokeDasharray="4 3"
          />
          <Label x={CHART.x + CHART.w} y={CHART.y - 8} anchor="end" size={8} tone="block" mono>
            {copy.limit}
          </Label>
        </g>
      ) : null}

      {state.lines.map(({ line, points }) => (
        <path
          key={line.key}
          d={linePath(CHART, spec, points)}
          fill="none"
          stroke={toneColor(line.tone)}
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      ))}
      <line
        x1={chartX(CHART, spec, ms)}
        x2={chartX(CHART, spec, ms)}
        y1={CHART.y}
        y2={CHART.y + CHART.h}
        stroke={FAINT}
        strokeWidth={0.8}
      />
      {timeTicks(spec.spanMs).map((tick, index) => (
        <Label
          key={tick}
          x={chartX(CHART, spec, tick)}
          y={CHART.y + CHART.h + 9}
          anchor={index === 0 ? "start" : index === 2 ? "end" : "middle"}
          size={8}
          mono
        >
          {`${Math.round(tick / 1000)}s`}
        </Label>
      ))}
      {state.marks.map((mark, index) => {
        if (mark.t > ms) return null;
        const x = chartX(CHART, spec, mark.t);
        const late = x > CHART.x + CHART.w * 0.72;
        return (
          <g key={mark.name}>
            <line
              x1={x}
              x2={x}
              y1={CHART.y}
              y2={CHART.y + CHART.h + (index % 2 === 0 ? 22 : 34)}
              stroke={mark.name === "query-canceled" ? toneColor("fail") : FAINT}
              strokeWidth={0.8}
              strokeDasharray="2 2"
            />
            <Label
              x={late ? x - 3 : x + 3}
              y={CHART.y + CHART.h + (index % 2 === 0 ? 22 : 34)}
              anchor={late ? "end" : "start"}
              size={8}
              tone={mark.name === "query-canceled" ? "fail" : "idle"}
            >
              {copy.marks[mark.name] ?? mark.name}
            </Label>
          </g>
        );
      })}

      <Label x={10} y={232} anchor="start" size={11} weight={600} tone="on">
        {caption}
      </Label>
      {ended ? (
        <Label x={342} y={232} anchor="end" size={12} weight={700} tone={outcomeTone}>
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}
