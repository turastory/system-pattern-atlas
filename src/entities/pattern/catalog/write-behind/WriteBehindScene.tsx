import { COPY } from "@/entities/pattern/catalog/write-behind/copy";
import {
  BEHIND_RUNS,
  countUntil,
  flushMarks,
  runTimeAt,
  SCENE_TIMING,
  type BehindRun,
  type LaneId,
  type SceneId,
} from "@/entities/pattern/catalog/write-behind/simulation";
import {
  queuePath,
  secondsLabel,
  tickColor,
  timeX,
} from "@/entities/pattern/catalog/write-behind/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { FAINT, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 236;
const X0 = 58;
const X1 = 340;
const LANES: readonly LaneId[] = ["app", "queue", "pg"];
const LANE_Y: Record<LaneId, number> = { app: 50, queue: 108, pg: 156 };
const QUEUE_HEIGHT = 30;
const AXIS_Y = 192;
const FOOT_Y = 226;

function outcomeText(scene: BehindRun, copy: (typeof COPY)["ko" | "en"]): string {
  if (scene.id === "through") return copy.outcome.through(scene.statements);
  if (scene.id === "buffer") return copy.outcome.buffer(scene.statements, scene.rowsWritten);
  if (scene.id === "kill") return copy.outcome.kill(scene.lost);
  return copy.outcome.stream(scene.lost);
}

/** One chapter's scene: acks, the queue of writes the database lacks, and the flushes. */
export function WriteBehindScene({ scene: id }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const scene = BEHIND_RUNS[id];
  const now = runTimeAt(scene, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const x = (at: number) => timeX(scene.endMs, at, X0, X1);
  const maxPending = Math.max(1, ...scene.queue.map((point) => point.pending));
  const scale = QUEUE_HEIGHT / Math.max(maxPending, 20);
  const killed = scene.killedAt !== undefined && now >= scene.killedAt;
  const down = killed && (scene.restartedAt === undefined || now < scene.restartedAt);
  const queueTone = !down ? "probe" : scene.restartedAt === undefined ? "fail" : "block";
  const acked = countUntil(
    scene.acks.map((ack) => ack.at),
    now,
  );
  const rows = scene.flushes.filter((flush) => flush.at <= now).reduce((n, f) => n + f.rows, 0);
  const marks = scene.id === "through" ? [] : flushMarks(scene.flushes);
  const queueBase = LANE_Y.queue + 12;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>
      <Label x={X1} y={27} anchor="end" size={10} mono weight={650} tone="on">
        {copy.counter(acked, Math.min(rows, scene.rowsWritten))}
      </Label>

      {LANES.map((lane) => (
        <TxLane
          key={lane}
          x={8}
          y={lane === "queue" ? queueBase : LANE_Y[lane]}
          w={X1 - 8}
          label={copy.lane[lane]}
          role={lane === "app" ? "client" : lane === "queue" ? "queue" : "store"}
          chipWidth={44}
          fontSize={10}
        />
      ))}

      <path
        d={queuePath(scene.queue, now, x, queueBase, scale)}
        fill={STATE[queueTone].soft}
        stroke={STATE[queueTone].strong}
        strokeWidth={0.9}
      />

      {scene.acks.map((ack) =>
        ack.at <= now ? (
          <line
            key={`ack-${ack.version}-${ack.at}`}
            x1={x(ack.at)}
            x2={x(ack.at)}
            y1={LANE_Y.app - 6}
            y2={LANE_Y.app + 6}
            stroke={tickColor("on")}
            strokeWidth={0.8}
          />
        ) : null,
      )}

      {scene.id === "through"
        ? scene.flushes.map((flush, index) =>
            flush.at <= now ? (
              <line
                key={`db-${index}`}
                x1={x(flush.at)}
                x2={x(flush.at)}
                y1={LANE_Y.pg - 6}
                y2={LANE_Y.pg + 6}
                stroke={tickColor("on")}
                strokeWidth={0.8}
              />
            ) : null,
          )
        : marks.map((mark) =>
            mark.at <= now ? (
              <g key={`flush-${mark.at}`}>
                <line
                  x1={x(mark.at)}
                  x2={x(mark.at)}
                  y1={LANE_Y.pg - 8}
                  y2={LANE_Y.pg + 8}
                  stroke={tickColor("probe")}
                  strokeWidth={2}
                />
                <Label x={x(mark.at)} y={LANE_Y.pg + 17} size={8.5} mono weight={650} tone="probe">
                  {mark.rows}
                </Label>
              </g>
            ) : null,
          )}

      {scene.killedAt !== undefined && killed ? (
        <g>
          <line
            x1={x(scene.killedAt)}
            x2={x(scene.killedAt)}
            y1={LANE_Y.app - 14}
            y2={LANE_Y.app + 12}
            stroke={tickColor("fail")}
            strokeWidth={1.8}
          />
          <Label
            x={x(scene.killedAt) - 4}
            y={LANE_Y.app + 20}
            anchor="end"
            size={9}
            mono
            weight={650}
            tone="fail"
          >
            {copy.killed}
          </Label>
        </g>
      ) : null}
      {scene.restartedAt !== undefined && now >= scene.restartedAt ? (
        <g>
          <line
            x1={x(scene.restartedAt)}
            x2={x(scene.restartedAt)}
            y1={LANE_Y.app - 14}
            y2={LANE_Y.app + 12}
            stroke={tickColor("probe")}
            strokeWidth={1.8}
          />
          <Label
            x={x(scene.restartedAt) + 4}
            y={LANE_Y.app + 20}
            anchor="start"
            size={9}
            weight={650}
            tone="probe"
          >
            {copy.restarted}
          </Label>
        </g>
      ) : null}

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
        {copy.seconds(secondsLabel(scene.endMs))}
      </Label>
      {ended ? (
        <Label
          x={WIDTH - 8}
          y={FOOT_Y}
          anchor="end"
          size={11.5}
          weight={700}
          tone={scene.lost > 0 ? "fail" : "probe"}
        >
          {outcomeText(scene, copy)}
        </Label>
      ) : null}
    </Diagram>
  );
}
