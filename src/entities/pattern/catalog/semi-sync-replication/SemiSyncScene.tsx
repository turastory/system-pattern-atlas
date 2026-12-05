import { COPY } from "@/entities/pattern/catalog/semi-sync-replication/copy";
import {
  barShareAt,
  phaseAt,
  runTimeAt,
  SCENE_TIMING,
  SCENES,
  type BarsScene,
  type SceneId,
  type TimelineScene,
} from "@/entities/pattern/catalog/semi-sync-replication/simulation";
import {
  bandTone,
  barWidth,
  clampCenter,
  opTone,
  rowStarts,
  spanLabel,
  textWidth,
  timeX,
} from "@/entities/pattern/catalog/semi-sync-replication/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { FAINT, STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 238;
const X0 = 62;
const X1 = 340;
const AXIS_Y = 182;
const MARK_Y = 212;
const FOOT_Y = 228;
const LABEL_SIZE = 10;
const LANE_Y: Record<number, readonly number[]> = { 2: [70, 132], 3: [52, 100, 148] };

type Copy = (typeof COPY)[keyof typeof COPY];

/** One recorded run: a timeline replayed left to right, or a bar chart of commit times. */
export function SemiSyncScene({ scene: id }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const scene = SCENES[id];
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>
      {scene.kind === "timeline" ? (
        <Timeline scene={scene} copy={copy} elapsed={elapsed} />
      ) : (
        <Bars scene={scene} copy={copy} elapsed={elapsed} />
      )}
    </Diagram>
  );
}

function Timeline({
  scene,
  copy,
  elapsed,
}: {
  readonly scene: TimelineScene;
  readonly copy: Copy;
  readonly elapsed: number;
}) {
  const now = runTimeAt(scene, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const laneY = new Map(
    scene.lanes.map((lane, index) => [lane, LANE_Y[scene.lanes.length]![index]!]),
  );
  const x = (at: number) => timeX(scene, at, X0, X1);
  // Readings taken after the run go on one line under the axis, each after its node name.
  const markTexts = scene.marks.map(
    (mark) => `${copy.lane[mark.lane]}: ${copy.mark[mark.id](mark.value)}`,
  );
  const markX = rowStarts(markTexts, 8, 14, LABEL_SIZE);
  const outcomeTone = scene.ops.some((op) => op.tone === "fail")
    ? "fail"
    : scene.ops.some((op) => op.tone === "block")
      ? "block"
      : "on";

  return (
    <g>
      {scene.bands.map((band) => {
        if (now < band.from) return null;
        const y = laneY.get(band.lane)!;
        const tone = bandTone(band.kind);
        const from = x(band.from);
        const to = Math.max(from + 1, x(Math.min(now, band.to)));
        const text = copy.band[band.kind];
        return (
          <g key={`${band.lane}-${band.kind}`}>
            <rect
              x={from}
              y={y - 10}
              width={to - from}
              height={20}
              fill={STATE[tone].soft}
              stroke={STATE[tone].strong}
              strokeWidth={0.8}
              strokeDasharray="3 2"
            />
            <Label
              x={clampCenter(to - textWidth(text, 9) / 2 - 2, textWidth(text, 9), from, X1)}
              y={y + 19}
              size={9}
              tone={tone}
            >
              {text}
            </Label>
          </g>
        );
      })}

      {scene.lanes.map((lane) => (
        <TxLane
          key={lane}
          x={8}
          y={laneY.get(lane)!}
          w={X1 - 8}
          label={copy.lane[lane]}
          chipWidth={48}
          fontSize={10}
        />
      ))}

      {scene.ops.map((op) => {
        const phase = phaseAt(op, now);
        if (phase === "pending") return null;
        const y = laneY.get(op.lane)!;
        const from = x(op.from);
        const to = Math.max(from + 2, x(Math.min(now, op.to)));
        const tone = opTone(op, phase);
        const text =
          phase === "done" && op.result ? `${op.label}: ${copy.result[op.result]}` : op.label;
        const width = textWidth(text, LABEL_SIZE);
        return (
          <g key={op.id}>
            <rect
              x={from}
              y={y - 6}
              width={to - from}
              height={12}
              rx={3}
              fill={tone === "fail" || tone === "block" ? STATE[tone].soft : "white"}
              stroke={toneColor(tone)}
              strokeWidth={phase === "running" ? 1.8 : 1.3}
            />
            {text ? (
              <Label
                x={clampCenter((from + to) / 2, width, X0 - 4, WIDTH - 6)}
                y={y - 15}
                size={LABEL_SIZE}
                mono
                weight={phase === "done" ? 650 : 500}
                tone={tone}
              >
                {text}
              </Label>
            ) : null}
          </g>
        );
      })}

      {markTexts.map((text, index) => {
        const mark = scene.marks[index]!;
        if (now < mark.at) return null;
        return (
          <Label
            key={`${mark.lane}-${mark.id}`}
            x={markX[index]!}
            y={MARK_Y}
            anchor="start"
            size={LABEL_SIZE}
            weight={650}
            tone={mark.tone}
          >
            {text}
          </Label>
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
        {copy.span(spanLabel(scene))}
      </Label>
      {ended ? (
        <Label x={WIDTH - 8} y={FOOT_Y} anchor="end" size={11.5} weight={700} tone={outcomeTone}>
          {copy.outcome[scene.id]}
        </Label>
      ) : null}
    </g>
  );
}

const BAR_X = 110;
const BAR_MAX = 180;

function Bars({
  scene,
  copy,
  elapsed,
}: {
  readonly scene: BarsScene;
  readonly copy: Copy;
  readonly elapsed: number;
}) {
  const share = barShareAt(elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const maxMs = Math.max(...scene.bars.map((bar) => bar.medianMs));
  const step = scene.bars.length > 3 ? 34 : 42;
  const top = scene.bars.length > 3 ? 44 : 52;
  return (
    <g>
      {scene.bars.map((bar, index) => {
        const y = top + index * step;
        const width = Math.max(2, barWidth(bar.medianMs, maxMs, BAR_MAX) * share);
        const tone = bar.waits ? "on" : "idle";
        return (
          <g key={bar.label}>
            <Label x={BAR_X - 8} y={y} anchor="end" size={LABEL_SIZE} mono weight={600}>
              {bar.label}
            </Label>
            <rect
              x={BAR_X}
              y={y - 8}
              width={width}
              height={16}
              rx={3}
              fill="white"
              stroke={toneColor(tone)}
              strokeWidth={1.3}
            />
            {share >= 1 ? (
              <Label x={BAR_X + width + 6} y={y} anchor="start" size={LABEL_SIZE} mono weight={650}>
                {copy.span(bar.medianMs.toFixed(1))}
              </Label>
            ) : null}
          </g>
        );
      })}
      <Label x={8} y={FOOT_Y} anchor="start" size={9.5}>
        {copy.median}
      </Label>
      {ended ? (
        <Label x={WIDTH - 8} y={FOOT_Y} anchor="end" size={11.5} weight={700} tone="block">
          {copy.outcome[scene.id]}
        </Label>
      ) : null}
    </g>
  );
}
