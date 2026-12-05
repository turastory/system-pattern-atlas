import { COPY } from "@/entities/pattern/catalog/split-brain/copy";
import {
  phaseAt,
  runTimeAt,
  SCENE_TIMING,
  SCENES,
  type SceneId,
} from "@/entities/pattern/catalog/split-brain/simulation";
import {
  bandColors,
  isStrip,
  opTone,
  spanLabel,
  timeX,
} from "@/entities/pattern/catalog/split-brain/stage";
import {
  clampCenter,
  rowStarts,
  textWidth,
} from "@/entities/pattern/catalog/network-partition/stage";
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
const BAND_SIZE = 9;
const LANE_Y: Record<number, readonly number[]> = { 2: [70, 130], 3: [48, 98, 148] };

/**
 * One recorded run: members (or lock clients) as lanes, writes as ticks, who leads as strips
 * under the lane, the cut as a frame around it.
 */
export function SplitBrainScene({ scene: id }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const scene = SCENES[id];
  const now = runTimeAt(scene, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const laneY = new Map(
    scene.lanes.map((lane, index) => [lane.id, LANE_Y[scene.lanes.length]![index]!]),
  );
  const x = (at: number) => timeX(scene, at, X0, X1);
  const markTexts = scene.marks.map((mark) => copy.mark[mark.id](mark.values));
  const markX = rowStarts(markTexts, 8, 14, LABEL_SIZE);
  const lost = scene.lost && now >= scene.lost.at ? scene.lost : undefined;
  const lostTicks = lost ? scene.ticks.filter((tick) => tick.lane === lost.lane) : [];
  // Where each visible strip's word sits, so a frame's word on the same lane can give way.
  const stripWords = scene.bands.flatMap((band) => {
    if (now < band.from || !isStrip(band.kind)) return [];
    const width = textWidth(copy.band[band.kind], BAND_SIZE);
    const from = x(band.from);
    if (x(band.to) - from < width) return [];
    const center = clampCenter(from + width / 2 + 1, width, X0 - 2, WIDTH - 4);
    return [{ lane: band.lane, left: center - width / 2, right: center + width / 2 }];
  });
  const outcomeTone = id === "quorum" || id === "fence" ? "probe" : "fail";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>

      {scene.healAt !== undefined && now >= scene.healAt && scene.healAt <= scene.endMs ? (
        <g>
          <line
            x1={x(scene.healAt)}
            x2={x(scene.healAt)}
            y1={22}
            y2={AXIS_Y}
            stroke={FAINT}
            strokeWidth={1}
            strokeDasharray="2 2"
          />
          <Label
            x={clampCenter(
              x(scene.healAt),
              textWidth(copy.heal, 9),
              X0 + 16,
              X1 - textWidth(copy.span(spanLabel(scene)), 9) - 8,
            )}
            y={AXIS_Y + 12}
            size={9}
          >
            {copy.heal}
          </Label>
        </g>
      ) : null}

      {scene.bands.map((band) => {
        if (now < band.from) return null;
        const y = laneY.get(band.lane)!;
        const colors = bandColors(band.kind);
        const from = x(band.from);
        const to = Math.max(from + 1, x(Math.min(now, band.to)));
        const text = copy.band[band.kind];
        const width = textWidth(text, BAND_SIZE);
        const key = `${band.lane}-${band.kind}-${band.from}`;
        // A strip shorter than its word (a brief "no leader") stays unlabelled.
        const fits = x(band.to) - from >= width;
        const frameCenter = clampCenter(to - width / 2 - 2, width, X0 + 40, X1);
        if (isStrip(band.kind))
          return (
            <g key={key}>
              <rect
                x={from}
                y={y + 9}
                width={to - from}
                height={4}
                fill={colors.soft}
                stroke={colors.strong}
                strokeWidth={0.8}
              />
              {fits ? (
                <Label
                  x={clampCenter(from + width / 2 + 1, width, X0 - 2, WIDTH - 4)}
                  y={y + 22}
                  size={BAND_SIZE}
                  tone={colors.tone}
                  weight={600}
                >
                  {text}
                </Label>
              ) : null}
            </g>
          );
        return (
          <g key={key}>
            <rect
              x={from}
              y={y - 8}
              width={to - from}
              height={16}
              fill={colors.soft}
              stroke={colors.strong}
              strokeWidth={0.8}
              strokeDasharray="3 2"
              opacity={0.7}
            />
            {stripWords.some(
              (word) =>
                word.lane === band.lane &&
                word.left < frameCenter + width / 2 + 2 &&
                frameCenter - width / 2 - 2 < word.right,
            ) ? null : (
              <Label x={frameCenter} y={y + 22} size={BAND_SIZE} tone={colors.tone}>
                {text}
              </Label>
            )}
          </g>
        );
      })}

      {scene.lanes.map((lane) => (
        <TxLane
          key={lane.id}
          x={8}
          y={laneY.get(lane.id)!}
          w={X1 - 8}
          label={lane.label}
          chipWidth={48}
          fontSize={10}
        />
      ))}

      {scene.ticks.map((tick) => {
        if (now < tick.at) return null;
        const y = laneY.get(tick.lane)!;
        const faded = lost?.lane === tick.lane;
        const text = tick.label === undefined ? undefined : (copy.tick[tick.label] ?? tick.label);
        return (
          <g key={`${tick.lane}-${tick.at}`} opacity={faded ? 0.3 : 1}>
            <line
              x1={x(tick.at)}
              x2={x(tick.at)}
              y1={y - 6}
              y2={y + 6}
              stroke={toneColor(tick.tone)}
              strokeWidth={1.2}
            />
            {text && !faded ? (
              <Label
                x={clampCenter(x(tick.at), textWidth(text, 9), X0, X1)}
                y={y - 14}
                size={9}
                mono
                weight={600}
                tone={tick.tone}
              >
                {text}
              </Label>
            ) : null}
          </g>
        );
      })}

      {lost && lostTicks.length > 0 ? (
        <g>
          <line
            x1={x(lostTicks[0]!.at) - 2}
            x2={x(lostTicks.at(-1)!.at) + 2}
            y1={laneY.get(lost.lane)!}
            y2={laneY.get(lost.lane)!}
            stroke={toneColor("fail")}
            strokeWidth={1.6}
          />
          <Label
            x={clampCenter(
              (x(lostTicks[0]!.at) + x(lostTicks.at(-1)!.at)) / 2,
              textWidth(copy.lost, LABEL_SIZE),
              X0,
              X1,
            )}
            y={laneY.get(lost.lane)! - 15}
            size={LABEL_SIZE}
            weight={650}
            tone="fail"
          >
            {copy.lost}
          </Label>
        </g>
      ) : null}

      {scene.ops.map((op) => {
        const phase = phaseAt(op, now);
        if (phase === "pending") return null;
        const y = laneY.get(op.lane)!;
        const from = x(op.from);
        const to = Math.max(from + 2, x(Math.min(now, op.to)));
        const tone = opTone(op, phase);
        const text = phase === "done" ? `${op.label}: ${op.result}` : op.label;
        const width = textWidth(text, LABEL_SIZE);
        return (
          <g key={op.id}>
            <rect
              x={from}
              y={y - 5}
              width={to - from}
              height={10}
              rx={3}
              fill={tone === "fail" || tone === "block" ? STATE[tone].soft : "white"}
              stroke={toneColor(tone)}
              strokeWidth={phase === "running" ? 1.8 : 1.3}
            />
            <Label
              x={clampCenter((from + to) / 2, width, X0 - 4, WIDTH - 6)}
              y={y - 13}
              size={LABEL_SIZE}
              mono
              weight={phase === "done" ? 650 : 500}
              tone={tone}
            >
              {text}
            </Label>
          </g>
        );
      })}

      {markTexts.map((text, index) => {
        const mark = scene.marks[index]!;
        if (now < mark.at) return null;
        return (
          <Label
            key={mark.id}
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
          {copy.outcome[id]}
        </Label>
      ) : null}
    </Diagram>
  );
}
