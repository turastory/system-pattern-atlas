import { COPY } from "@/entities/pattern/catalog/pacelc/copy";
import {
  runTimeAt,
  SCENE_END_MS,
  SCENE_TIMING,
  SCENES,
  type SceneId,
} from "@/entities/pattern/catalog/pacelc/simulation";
import {
  along,
  clampCenter,
  rowStarts,
  sceneNumbers,
  textWidth,
  timeX,
} from "@/entities/pattern/catalog/pacelc/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { FAINT, INK, STATE, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 240;
const X0 = 44;
const X1 = 342;
const LANE_Y = [50, 94, 140] as const;
const LANES = ["A", "B", "C"] as const;
/**
 * Reads on C sit in two rows below its lane, alternating so long reads don't cover each other;
 * each label goes left of its bar, clear of the replication lines that end on the lane.
 */
const READ_ROW = [12, 25] as const;
const AXIS_Y = 186;
const COUNT_Y = 214;
const FOOT_Y = 232;
const SIZE = 10;

/**
 * One fixed model run: regions as lanes, writes as bars on the leader's lane from send to ack,
 * replication as lines from the leader to each follower, reads from region C as bars on C's
 * lane, red when stale. Counters below; the outcome at the end. Reduced motion holds the end.
 */
export function PacelcScene({ scene: id }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const run = SCENES[id];
  const now = runTimeAt(elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const x = (at: number) => timeX(at, SCENE_END_MS, X0, X1);
  const numbers = sceneNumbers(run);
  const readsDone = run.reads.filter((read) => read.respondedAt <= now);
  const counts =
    run.reads.length === 0
      ? numbers.lagMs.map((lag, index) => copy.lag(LANES[index + 1]!, lag))
      : [
          copy.write(numbers.writeMs),
          copy.read(numbers.readMs ?? 0),
          copy.stale(readsDone.filter((read) => read.stale).length, readsDone.length),
        ];
  const countX = rowStarts(counts, 8, 16, SIZE);
  const countTone = (index: number): Tone =>
    index === 2 && readsDone.some((read) => read.stale) ? "fail" : "on";
  const endTone: Tone =
    run.reads.length === 0 ? "block" : run.reads.some((read) => read.stale) ? "fail" : "on";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>

      {LANE_Y.map((y, index) => (
        <TxLane
          key={LANES[index]}
          x={8}
          y={y}
          w={X1 - 8}
          label={LANES[index]}
          role={index === 0 ? "service" : "store"}
          chipWidth={26}
          fontSize={10}
        />
      ))}

      {run.writes.flatMap((write) =>
        write.appliedAt.slice(1).map((applied, index) => {
          const from = write.appliedAt[0]!;
          if (now < from) return null;
          const lane = index + 1;
          const [x2, y2] = along(
            x(from),
            LANE_Y[0],
            x(applied),
            LANE_Y[lane]!,
            (now - from) / (applied - from),
          );
          return (
            <g key={`${write.version}-${lane}`}>
              <line x1={x(from)} y1={LANE_Y[0]} x2={x2} y2={y2} stroke={FAINT} strokeWidth={1.2} />
              {now >= applied ? (
                <circle cx={x(applied)} cy={LANE_Y[lane]} r={3} fill={INK} />
              ) : null}
            </g>
          );
        }),
      )}

      {run.writes.map((write) => {
        if (now < write.invokedAt) return null;
        const from = x(write.invokedAt);
        const to = Math.max(from + 3, x(Math.min(now, write.ackedAt)));
        const label = `w${write.version}`;
        return (
          <g key={write.version}>
            <rect
              x={from}
              y={LANE_Y[0] - 5}
              width={to - from}
              height={10}
              rx={3}
              fill="white"
              stroke={toneColor("on")}
              strokeWidth={now < write.ackedAt ? 1.8 : 1.3}
            />
            <Label
              x={clampCenter((from + to) / 2, textWidth(label, SIZE), X0 - 4, WIDTH - 6)}
              y={LANE_Y[0] - 14}
              size={SIZE}
              mono
              weight={650}
            >
              {label}
            </Label>
          </g>
        );
      })}

      {run.reads.map((read, index) => {
        if (now < read.invokedAt) return null;
        const done = now >= read.respondedAt;
        const tone: Tone = done && read.stale ? "fail" : "on";
        const row = READ_ROW[index % 2]!;
        const y = LANE_Y[2] + row;
        const from = x(read.invokedAt);
        const to = Math.max(from + 3, x(Math.min(now, read.respondedAt)));
        const label = done ? `=${read.version}` : "r";
        return (
          <g key={read.invokedAt}>
            <rect
              x={from}
              y={y - 4}
              width={to - from}
              height={8}
              rx={2.5}
              fill={tone === "fail" ? STATE.fail.soft : "white"}
              stroke={toneColor(tone)}
              strokeWidth={done ? 1.3 : 1.8}
            />
            <Label x={from - 3} y={y} anchor="end" size={SIZE} mono weight={650} tone={tone}>
              {label}
            </Label>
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
      <Label x={X0} y={AXIS_Y + 10} size={9} mono>
        0
      </Label>
      <Label x={X1} y={AXIS_Y + 10} anchor="end" size={9} mono>
        {copy.span(SCENE_END_MS)}
      </Label>

      {counts.map((text, index) => (
        <Label
          key={text}
          x={countX[index]!}
          y={COUNT_Y}
          anchor="start"
          size={SIZE}
          weight={600}
          tone={countTone(index)}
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
