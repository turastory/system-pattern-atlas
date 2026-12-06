import { COPY } from "@/entities/pattern/catalog/batching/copy";
import {
  LOAD_RUNS,
  LOADS,
  REQUEST_SCENES,
  SCENE_TIMING,
  type LoadId,
  type SceneId,
} from "@/entities/pattern/catalog/batching/simulation";
import {
  barWidth,
  durationLabel,
  loadColor,
  timeX,
} from "@/entities/pattern/catalog/batching/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOAD_HEIGHT = 212;
const BAR_X = 8;
const BAR_W = 270;
const ROW_TOP = 34;
const ROW_H = 44;
const MAX_MS = Math.max(...LOADS.map((id) => LOAD_RUNS[id].elapsedMs));

type Copy = (typeof COPY)["ko" | "en"];

function duration(ms: number, copy: Copy): string {
  const label = durationLabel(ms);
  return `${label.value}${copy.unit[label.unit]}`;
}

/** The load chapters: one bar per way of loading the same rows, up to this chapter's way. */
function LoadScene({ id, copy, progress }: { id: LoadId; copy: Copy; progress: number }) {
  const now = progress * MAX_MS;
  const shown = LOADS.slice(0, LOADS.indexOf(id) + 1);
  return (
    <Diagram width={WIDTH} height={LOAD_HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={10.5} mono>
        {copy.loadHeader}
      </Label>
      {shown.map((loadId, index) => {
        const run = LOAD_RUNS[loadId];
        const y = ROW_TOP + index * ROW_H;
        const isCurrent = loadId === id;
        const isDone = now >= run.elapsedMs;
        const isBatched = run.statements < 1000;
        return (
          <g key={loadId} opacity={isCurrent ? 1 : 0.5}>
            <Label x={BAR_X} y={y} anchor="start" size={10} weight={isCurrent ? 650 : 400}>
              {copy.load[loadId]}
            </Label>
            <rect x={BAR_X} y={y + 8} width={BAR_W} height={10} fill="none" stroke={WIRE} />
            <rect
              x={BAR_X}
              y={y + 8}
              width={barWidth(Math.min(run.elapsedMs, now), MAX_MS, BAR_W)}
              height={10}
              fill={isDone ? loadColor(isBatched) : FAINT}
            />
            <Label x={BAR_X} y={y + 28} anchor="start" size={9} mono>
              {copy.loadDetail(run.statements, run.commits)}
            </Label>
            {isDone ? (
              <Label
                x={WIDTH - 8}
                y={y + 13}
                anchor="end"
                size={11}
                mono
                weight={700}
                tone={isBatched ? "probe" : "block"}
              >
                {duration(run.elapsedMs, copy)}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

const LANE_TOP = 46;
const LANE_H = 48;
const X0 = 8;
const X1 = 344;

/** The request chapters: each lane is one run's queries on its connection over time. */
function RequestScene({
  id,
  copy,
  progress,
}: {
  id: "nPlusOne" | "window";
  copy: Copy;
  progress: number;
}) {
  const scene = REQUEST_SCENES[id];
  const now = progress * scene.endMs;
  const axisY = LANE_TOP + scene.lanes.length * LANE_H - 14;
  const height = axisY + 22;
  const x = (at: number) => timeX(scene.endMs, at, X0, X1);
  const end = durationLabel(scene.endMs);
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>
      {scene.lanes.map((lane, index) => {
        const y = LANE_TOP + index * LANE_H;
        const p50 = durationLabel(lane.p50Ms);
        return (
          <g key={lane.run}>
            <Label x={X0} y={y - 12} anchor="start" size={10} weight={650}>
              {copy.lanes[id][index]}
            </Label>
            {progress >= 1 ? (
              <Label x={X1} y={y - 12} anchor="end" size={9.5} mono tone="on">
                {`${copy.queries(lane.total)}, ${copy.p50(p50.value, copy.unit[p50.unit])}`}
              </Label>
            ) : null}
            <line x1={X0} x2={X1} y1={y + 5} y2={y + 5} stroke={WIRE} />
            {lane.queries.map((query, queryIndex) => {
              if (query.start > now) return null;
              const to = Math.min(query.to, now, scene.endMs);
              return (
                <rect
                  key={queryIndex}
                  x={x(query.start)}
                  y={y}
                  width={Math.max(1, x(to) - x(query.start) - 0.6)}
                  height={10}
                  fill={query.to <= now ? loadColor(query.size > 1) : FAINT}
                />
              );
            })}
          </g>
        );
      })}
      {progress < 1 ? (
        <line x1={x(now)} x2={x(now)} y1={axisY - 6} y2={axisY} stroke={FAINT} strokeWidth={1.6} />
      ) : null}
      <line x1={X0} x2={X1} y1={axisY} y2={axisY} stroke={WIRE} />
      <Label x={X0} y={axisY + 10} size={9} mono anchor="start">
        0
      </Label>
      <Label x={X1} y={axisY + 10} anchor="end" size={9} mono>
        {`${end.value}${copy.unit[end.unit]}`}
      </Label>
    </Diagram>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function BatchingScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "nPlusOne" || scene === "window")
    return <RequestScene id={scene} copy={copy} progress={progress} />;
  return <LoadScene id={scene} copy={copy} progress={progress} />;
}
