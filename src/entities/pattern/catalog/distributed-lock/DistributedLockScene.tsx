import { COPY } from "@/entities/pattern/catalog/distributed-lock/copy";
import {
  LOCK_RUNS,
  overlaps,
  runTimeAt,
  SCENE_TIMING,
  type LaneId,
  type SceneId,
} from "@/entities/pattern/catalog/distributed-lock/simulation";
import {
  laneYs,
  shownSpan,
  spanLabel,
  spanTone,
  timeX,
} from "@/entities/pattern/catalog/distributed-lock/stage";
import { clampCenter, textWidth } from "@/entities/pattern/catalog/network-partition/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { FAINT, STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 238;
const X0 = 62;
const X1 = 340;
const AXIS_Y = 198;
const FOOT_Y = 230;
const LABEL_SIZE = 10;
const SPAN_SIZE = 8.5;

const isClient = (lane: LaneId) => lane === "A" || lane === "B" || lane === "C";

/** One chapter's scene: a recorded lock run on client and server lanes over time. */
export function DistributedLockScene({ scene: id }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const scene = LOCK_RUNS[id];
  const now = runTimeAt(scene, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const x = (at: number) => timeX(scene.endMs, at, X0, X1);
  const ys = laneYs(
    scene.lanes.length,
    scene.lanes.length > 3 ? 40 : 46,
    scene.lanes.length > 3 ? 170 : 162,
  );
  const yOf = (lane: LaneId) => ys[scene.lanes.indexOf(lane)] ?? 0;
  const both = overlaps(scene);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>

      {scene.lanes.map((lane) => (
        <TxLane
          key={lane}
          x={8}
          y={yOf(lane)}
          w={X1 - 8}
          label={copy.lane(lane, id)}
          role={isClient(lane) ? "client" : "store"}
          chipWidth={48}
          fontSize={10}
        />
      ))}

      {scene.spans.map((full, index) => {
        const span = shownSpan(full, now);
        if (!span) return null;
        const y = yOf(span.lane);
        const from = x(span.from);
        const width = Math.max(1, x(span.to) - from);
        const tone = spanTone(span);
        if (span.kind === "hold")
          return (
            <g key={index}>
              <rect
                x={from}
                y={y + 7}
                width={width}
                height={4}
                fill={STATE.probe.soft}
                stroke={STATE.probe.strong}
                strokeWidth={0.8}
              />
              {both.map((range) => {
                const a = Math.max(range.from, span.from);
                const b = Math.min(range.to, span.to);
                return b > a ? (
                  <rect
                    key={range.from}
                    x={x(a)}
                    y={y + 6}
                    width={Math.max(1, x(b) - x(a))}
                    height={6}
                    fill={STATE.fail.soft}
                    stroke={STATE.fail.strong}
                    strokeWidth={0.9}
                  />
                ) : null;
              })}
            </g>
          );
        const text =
          span.kind === "key" ? (span.label ?? "") : (copy.span[span.label ?? span.kind] ?? "");
        const fullWidth = x(full.to) - x(full.from);
        const showText = text && textWidth(text, SPAN_SIZE) + 2 <= fullWidth;
        const keyTone = span.kind === "key" && !span.stale;
        return (
          <g key={index}>
            <rect
              x={from}
              y={y - 6}
              width={width}
              height={12}
              rx={keyTone ? 3 : 0}
              fill={keyTone ? "white" : tone === "on" ? "white" : STATE[tone].soft}
              stroke={toneColor(tone)}
              strokeWidth={keyTone ? 1.1 : 0.8}
              strokeDasharray={keyTone ? undefined : "3 2"}
            />
            {showText && now >= full.from ? (
              <Label
                x={x(full.from) + fullWidth / 2}
                y={isClient(span.lane) ? y + 19 : y + 16}
                size={SPAN_SIZE}
                mono={span.kind === "key"}
                weight={650}
                tone={tone === "on" ? "on" : tone}
              >
                {text}
              </Label>
            ) : null}
          </g>
        );
      })}

      {scene.marks.map((mark, index) => {
        if (now < mark.at) return null;
        const y = yOf(mark.lane);
        const at = x(mark.at);
        const word = copy.mark[mark.text] ?? mark.text;
        const text =
          mark.lane === "store" && mark.tone === "block" ? `${word} ${copy.refused}` : word;
        return (
          <g key={`mark-${index}`}>
            <line
              x1={at}
              x2={at}
              y1={y - 6}
              y2={y + 6}
              stroke={toneColor(mark.tone)}
              strokeWidth={1.6}
            />
            {mark.quiet ? null : (
              <Label
                x={clampCenter(at, textWidth(text, LABEL_SIZE), X0, X1)}
                y={y - 14}
                size={LABEL_SIZE}
                mono
                weight={650}
                tone={mark.tone}
              >
                {text}
              </Label>
            )}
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
        {copy.seconds(spanLabel(scene))}
      </Label>
      {ended ? (
        <Label
          x={WIDTH - 8}
          y={FOOT_Y}
          anchor="end"
          size={11.5}
          weight={700}
          tone={scene.outcome === "safe" ? "probe" : "fail"}
        >
          {copy.outcome[id]}
        </Label>
      ) : null}
    </Diagram>
  );
}
