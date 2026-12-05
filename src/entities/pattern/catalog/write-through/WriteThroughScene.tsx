import { COPY } from "@/entities/pattern/catalog/write-through/copy";
import {
  countUntil,
  runTimeAt,
  SCENE_TIMING,
  WRITE_RUNS,
  type LaneId,
  type SceneId,
  type WriteRun,
} from "@/entities/pattern/catalog/write-through/simulation";
import { secondsLabel, tickColor, timeX } from "@/entities/pattern/catalog/write-through/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { FAINT, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 228;
const X0 = 58;
const X1 = 340;
const LANES: readonly LaneId[] = ["app", "pg", "redis"];
const LANE_Y: Record<LaneId, number> = { app: 54, pg: 100, redis: 146 };
const AXIS_Y = 184;
const FOOT_Y = 218;

function outcomeText(scene: WriteRun, copy: (typeof COPY)["ko" | "en"]): string {
  const value = scene.outcomeValue;
  if (scene.id === "dbOnly") return copy.outcome.dbOnly(value);
  if (scene.id === "sync") return copy.outcome.sync(value);
  if (scene.id === "oomKeep") return copy.outcome.oomKeep(value);
  if (scene.id === "oomDelete") return copy.outcome.oomDelete();
  return copy.outcome.bypassTtl(value);
}

/** One chapter's scene: a recorded run's writes on the app, PostgreSQL and Redis lanes. */
export function WriteThroughScene({ scene: id }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const scene = WRITE_RUNS[id];
  const now = runTimeAt(scene, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const x = (at: number) => timeX(scene.endMs, at, X0, X1);
  const writes = countUntil(scene.writes, now);
  const stale = countUntil(scene.staleReads, now);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>
      <Label x={X1} y={28} anchor="end" size={10} mono weight={650} tone={stale ? "fail" : "on"}>
        {copy.counter(stale, writes)}
      </Label>

      {scene.spans.map((span, index) =>
        now > span.from ? (
          <rect
            key={`span-${index}`}
            x={x(span.from)}
            y={LANE_Y[span.lane] - 9}
            width={Math.max(1, x(Math.min(now, span.to)) - x(span.from))}
            height={18}
            fill={STATE.fail.soft}
          />
        ) : null,
      )}

      {LANES.map((lane) => (
        <TxLane
          key={lane}
          x={8}
          y={LANE_Y[lane]}
          w={X1 - 8}
          label={copy.lane[lane]}
          role={lane === "app" ? "client" : lane === "pg" ? "store" : "cache"}
          chipWidth={44}
          fontSize={10}
        />
      ))}

      {scene.ticks.map((tick, index) =>
        tick.at <= now ? (
          <line
            key={index}
            x1={x(tick.at)}
            x2={x(tick.at)}
            y1={LANE_Y[tick.lane] - 6}
            y2={LANE_Y[tick.lane] + 6}
            stroke={tickColor(tick.tone)}
            strokeWidth={tick.tone === "on" ? 0.9 : 1.3}
          />
        ) : null,
      )}

      {scene.flags.map((flag, index) =>
        flag.at <= now ? (
          <g key={`flag-${index}`}>
            <line
              x1={x(flag.at)}
              x2={x(flag.at)}
              y1={LANE_Y[flag.lane] - 12}
              y2={LANE_Y[flag.lane] + 12}
              stroke={tickColor(flag.tone)}
              strokeWidth={1.8}
            />
            <Label
              x={Math.min(x(flag.at), X1 - 30)}
              y={LANE_Y[flag.lane] + 22}
              size={9}
              mono
              weight={650}
              tone={flag.tone}
            >
              {flag.text}
            </Label>
          </g>
        ) : null,
      )}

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
          tone={scene.outcome === "fresh" ? "probe" : "fail"}
        >
          {outcomeText(scene, copy)}
        </Label>
      ) : null}
    </Diagram>
  );
}
