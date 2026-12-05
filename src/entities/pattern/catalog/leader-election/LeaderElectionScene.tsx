import { COPY } from "@/entities/pattern/catalog/leader-election/copy";
import {
  runTimeAt,
  SCENE_TIMING,
  SCENES,
  type SceneId,
} from "@/entities/pattern/catalog/leader-election/simulation";
import {
  bandColors,
  isStrip,
  spanLabel,
  timeX,
} from "@/entities/pattern/catalog/leader-election/stage";
import {
  clampCenter,
  rowStarts,
  textWidth,
} from "@/entities/pattern/catalog/network-partition/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { FAINT, INK, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 238;
const X0 = 54;
const X1 = 340;
const LANE_Y = [46, 98, 150] as const;
const AXIS_Y = 188;
const MARK_Y = 216;
const FOOT_Y = 232;
const LABEL_SIZE = 10;
const SMALL = 9;

/**
 * One recorded run: candidates as lanes, who leads as strips under the lane, a kill or a stop
 * as a frame around it, the leader's work as ticks, the leaderless window as a bracket.
 */
export function LeaderElectionScene({ scene: id }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const scene = SCENES[id];
  const now = runTimeAt(scene, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const laneY = new Map(scene.lanes.map((lane, index) => [lane.id, LANE_Y[index]!]));
  const x = (at: number) => timeX(scene, at, X0, X1);
  const span = copy.span(spanLabel(scene));
  const spanWidth = textWidth(span, SMALL);

  // Each flag takes the lowest of two rows above its lane where it clears the flags before it.
  const flagRows = new Map<string, number>();
  const rowRight = new Map<string, number>();
  for (const flag of [...scene.flags].sort((a, b) => a.at - b.at)) {
    const text = copy.flag[flag.id](flag.value);
    const width = textWidth(text, SMALL);
    const left = clampCenter(x(flag.at), width, X0 - 4, WIDTH - 6) - width / 2;
    const free = [0, 1].find(
      (row) => (rowRight.get(`${flag.lane}#${row}`) ?? -Infinity) < left - 4,
    );
    const row = free ?? 1;
    flagRows.set(`${flag.lane}-${flag.id}-${flag.at}`, row);
    rowRight.set(`${flag.lane}#${row}`, left + width);
  }

  const markTexts = scene.marks.map((mark) => copy.mark[mark.id](mark.values));
  const markX = rowStarts(markTexts, 8, 14, LABEL_SIZE);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>

      {scene.bands.map((band) => {
        if (now < band.from) return null;
        const y = laneY.get(band.lane)!;
        const colors = bandColors(band.kind);
        const from = x(band.from);
        const to = Math.max(from + 1, x(Math.min(now, band.to)));
        const key = `${band.lane}-${band.kind}-${band.from}`;
        if (!isStrip(band.kind))
          return (
            <rect
              key={key}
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
          );
        const text = copy.band[band.kind];
        const width = textWidth(text, SMALL);
        const fits = x(band.to) - from >= width + 2;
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
              strokeDasharray={band.kind === "stale" ? "3 2" : undefined}
            />
            {fits ? (
              <Label
                x={clampCenter(from + width / 2 + 1, width, X0 - 2, WIDTH - 4)}
                y={y + 21}
                size={SMALL}
                tone={colors.tone}
                weight={600}
              >
                {text}
              </Label>
            ) : null}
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
          chipWidth={38}
          fontSize={10}
        />
      ))}

      {scene.ticks.map((tick) =>
        now >= tick.at && tick.at >= scene.startMs ? (
          <line
            key={`${tick.lane}-${tick.at}`}
            x1={x(tick.at)}
            x2={x(tick.at)}
            y1={laneY.get(tick.lane)! - 5}
            y2={laneY.get(tick.lane)! + 5}
            stroke={INK}
            strokeWidth={1.1}
          />
        ) : null,
      )}

      {scene.flags.map((flag) => {
        if (now < flag.at) return null;
        const text = copy.flag[flag.id](flag.value);
        const width = textWidth(text, SMALL);
        const row = flagRows.get(`${flag.lane}-${flag.id}-${flag.at}`) ?? 0;
        const y = laneY.get(flag.lane)! - 14 - row * 12;
        const tone =
          flag.id === "elected" || flag.id === "handover"
            ? "probe"
            : flag.id === "stepDown" || flag.id === "notLeader" || flag.id === "stoppedLeading"
              ? "fail"
              : "block";
        return (
          <g key={`${flag.lane}-${flag.id}-${flag.at}`}>
            <line
              x1={x(flag.at)}
              x2={x(flag.at)}
              y1={laneY.get(flag.lane)! - 8}
              y2={laneY.get(flag.lane)! + 8}
              stroke={toneColor(tone)}
              strokeWidth={1.4}
            />
            <Label
              x={clampCenter(x(flag.at), width, X0 - 4, WIDTH - 6)}
              y={y}
              size={SMALL}
              mono
              weight={600}
              tone={tone}
            >
              {text}
            </Label>
          </g>
        );
      })}

      {scene.gap && now >= scene.gap.from ? (
        <g>
          <line
            x1={x(scene.gap.from)}
            x2={Math.max(x(scene.gap.from) + 1, x(Math.min(now, scene.gap.to)))}
            y1={AXIS_Y - 6}
            y2={AXIS_Y - 6}
            stroke={toneColor("fail")}
            strokeWidth={2}
          />
          <Label
            x={clampCenter(
              (x(scene.gap.from) + x(Math.min(now, scene.gap.to))) / 2,
              textWidth(copy.gap, SMALL),
              X0,
              X1 - spanWidth - 8,
            )}
            y={AXIS_Y + 12}
            size={SMALL}
            tone="fail"
            weight={600}
          >
            {copy.gap}
          </Label>
        </g>
      ) : null}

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
            tone={mark.id === "handover" || mark.id === "handoverMs" ? "probe" : "fail"}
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
      <Label x={X1} y={AXIS_Y + 12} anchor="end" size={SMALL} mono>
        {span}
      </Label>
      {ended ? (
        <Label
          x={WIDTH - 8}
          y={FOOT_Y}
          anchor="end"
          size={11.5}
          weight={700}
          tone={id === "plain" || id === "kube" ? "fail" : "probe"}
        >
          {copy.outcome[id]}
        </Label>
      ) : null}
    </Diagram>
  );
}
