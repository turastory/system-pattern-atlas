import { COPY } from "@/entities/pattern/catalog/cap-theorem/copy";
import {
  countsAt,
  SCENE_PARTITION,
  SCENE_PLAY_MS,
  SCENE_REQUESTS,
  SCENE_TIMING,
  SCENES,
  ticksShown,
  type SceneId,
} from "@/entities/pattern/catalog/cap-theorem/simulation";
import {
  opText,
  outcomeTone,
  rowStarts,
  tickEdge,
  tickX,
} from "@/entities/pattern/catalog/cap-theorem/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 214;
const X0 = 48;
const X1 = 344;
const LANE_Y = [50, 90, 130] as const;
const BOX_W = 22;
const BOX_H = 16;
const COUNT_Y = 176;
const FOOT_Y = 200;
const COUNT_SIZE = 10.5;
const TICKS = SCENE_REQUESTS.length;

/**
 * One fixed model run: replicas as lanes, one request per tick as a box on the lane of the
 * replica it went to, the partition as a band on r3's lane. Counters below; the outcome at the
 * end. Reduced motion holds the end frame.
 */
export function CapTheoremScene({ scene: id }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_PLAY_MS + SCENE_TIMING.holdMs, SCENE_PLAY_MS + 1);
  const run = SCENES[id];
  const shown = ticksShown(elapsed);
  const ended = elapsed >= SCENE_PLAY_MS;
  const counts = countsAt(run, shown);
  const cutShown = run.partitioned && shown > SCENE_PARTITION.from;
  const cutFrom = tickEdge(SCENE_PARTITION.from, TICKS, X0, X1);
  const cutTo = tickEdge(Math.min(shown, SCENE_PARTITION.until), TICKS, X0, X1);
  const countTexts = [
    copy.answered(counts.answered, counts.requests),
    copy.stale(counts.stale),
    ...(run.partitioned && ended ? [copy.lost(counts.lost)] : []),
  ];
  const countX = rowStarts(countTexts, 8, 16, COUNT_SIZE);
  const countTones = [
    counts.answered < counts.requests ? "block" : "on",
    counts.stale > 0 ? "fail" : "on",
    counts.lost > 0 ? "fail" : "on",
  ] as const;
  const endTone =
    run.report.lost > 0 || run.report.staleReads > 0
      ? "fail"
      : run.report.answered < run.report.requests
        ? "block"
        : "on";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>

      {cutShown ? (
        <g>
          <rect
            x={cutFrom}
            y={LANE_Y[2] - 14}
            width={Math.max(1, cutTo - cutFrom)}
            height={28}
            fill={STATE.block.soft}
            stroke={STATE.block.strong}
            strokeWidth={0.8}
            strokeDasharray="3 2"
          />
          <line
            x1={cutFrom}
            x2={Math.max(cutFrom + 1, cutTo)}
            y1={(LANE_Y[1] + LANE_Y[2]) / 2}
            y2={(LANE_Y[1] + LANE_Y[2]) / 2}
            stroke={STATE.block.strong}
            strokeWidth={1.4}
            strokeDasharray="4 3"
          />
          <Label x={cutFrom + 2} y={LANE_Y[2] + 24} anchor="start" size={9.5} tone="block">
            {copy.cut}
          </Label>
        </g>
      ) : null}

      {LANE_Y.map((y, replica) => (
        <TxLane
          key={replica}
          x={8}
          y={y}
          w={X1 - 8}
          label={`r${replica + 1}`}
          role="store"
          chipWidth={30}
          fontSize={10}
          gaps={run.ops
            .slice(0, shown)
            .filter((op) => op.replica === replica)
            .map((op) => {
              const x = tickX(op.tick, TICKS, X0, X1);
              return [x - BOX_W / 2, x + BOX_W / 2] as const;
            })}
        />
      ))}

      {run.ops.slice(0, shown).map((op) => {
        const x = tickX(op.tick, TICKS, X0, X1);
        const y = LANE_Y[op.replica]!;
        const tone = outcomeTone(op.outcome);
        return (
          <g key={op.tick}>
            <rect
              x={x - BOX_W / 2}
              y={y - BOX_H / 2}
              width={BOX_W}
              height={BOX_H}
              rx={4}
              fill={tone === "fail" || tone === "block" ? STATE[tone].soft : "white"}
              stroke={toneColor(tone)}
              strokeWidth={op.tick === shown - 1 && !ended ? 2 : 1.3}
            />
            <Label x={x} y={y + 0.5} size={10} mono weight={650} tone={tone}>
              {opText(op)}
            </Label>
          </g>
        );
      })}

      {countTexts.map((text, index) => (
        <Label
          key={text}
          x={countX[index]!}
          y={COUNT_Y}
          anchor="start"
          size={COUNT_SIZE}
          weight={600}
          tone={countTones[index]}
        >
          {text}
        </Label>
      ))}

      {ended ? (
        <Label x={WIDTH - 8} y={FOOT_Y} anchor="end" size={11.5} weight={700} tone={endTone}>
          {copy.outcome[id]}
        </Label>
      ) : null}
    </Diagram>
  );
}
