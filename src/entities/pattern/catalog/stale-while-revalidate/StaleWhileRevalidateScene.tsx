import { COPY } from "@/entities/pattern/catalog/stale-while-revalidate/copy";
import {
  countUntil,
  runTimeAt,
  SCENE_TIMING,
  SWR_RUNS,
  type Answer,
  type SceneId,
  type SwrRun,
} from "@/entities/pattern/catalog/stale-while-revalidate/simulation";
import {
  answerColor,
  latencyHeight,
  secondsLabel,
  timeX,
} from "@/entities/pattern/catalog/stale-while-revalidate/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { FAINT, GRID, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 228;
const X0 = 58;
const X1 = 340;
const BASE_Y = 128;
const CHART_H = 80;
const LANE_Y = 156;
const AXIS_Y = 180;
const LEGEND_Y = 202;
const FOOT_Y = 220;
const ANSWERS: readonly Answer[] = ["hit", "stale", "origin", "error"];
const LEGEND_X: Record<Answer, number> = { hit: 8, stale: 62, origin: 116, error: 196 };

function outcomeText(scene: SwrRun, copy: (typeof COPY)["ko" | "en"]): string {
  const slow = scene.requests.filter((request) => request.latency >= 500).length;
  const errors = scene.requests.filter((request) => request.answer === "error").length;
  if (scene.id === "burst" || scene.id === "swrBurst")
    return copy.outcome.origin(scene.origin.length);
  if (scene.id === "staleIfError") return copy.outcome.errors(errors);
  return copy.outcome.slow(slow);
}

function isBad(scene: SwrRun): boolean {
  if (scene.id === "burst") return true;
  if (scene.id === "plain" || scene.id === "pastWindow") return true;
  return false;
}

/** One chapter's scene: request latencies over time above the origin's own request log. */
export function StaleWhileRevalidateScene({ scene: id }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const scene = SWR_RUNS[id];
  const now = runTimeAt(scene, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const x = (at: number) => timeX(scene.endMs, at, X0, X1);
  const originNow = countUntil(
    scene.origin.map((request) => request.at),
    now,
  );
  const y = (ms: number) => BASE_Y - latencyHeight(ms, CHART_H);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>
      <Label x={X1} y={30} anchor="end" size={10} mono weight={650} tone="on">
        {copy.origin(originNow)}
      </Label>

      {[800, 1600].map((ms) => (
        <g key={ms}>
          <line x1={X0} x2={X1} y1={y(ms)} y2={y(ms)} stroke={GRID} strokeWidth={0.8} />
          <Label x={X0 - 6} y={y(ms)} anchor="end" size={9} mono>
            {copy.seconds(secondsLabel(ms))}
          </Label>
        </g>
      ))}
      <Label x={X0 - 6} y={BASE_Y - CHART_H - 15} anchor="end" size={9}>
        {copy.latency}
      </Label>
      <line x1={X0} x2={X1} y1={BASE_Y} y2={BASE_Y} stroke={WIRE} strokeWidth={1} />

      {scene.failAt !== undefined && now >= scene.failAt ? (
        <rect
          x={x(scene.failAt)}
          y={LANE_Y - 9}
          width={x(Math.min(now, scene.endMs)) - x(scene.failAt)}
          height={18}
          fill={STATE.fail.soft}
        />
      ) : null}

      {scene.requests.map((request, index) => {
        if (request.sent > now) return null;
        const waited = Math.min(request.latency, now - request.sent);
        const isAnswered = waited >= request.latency;
        return (
          <line
            key={index}
            x1={x(request.sent)}
            x2={x(request.sent)}
            y1={BASE_Y}
            y2={y(waited)}
            stroke={isAnswered ? answerColor(request.answer) : FAINT}
            strokeWidth={2.2}
          />
        );
      })}

      <TxLane
        x={8}
        y={LANE_Y}
        w={X1 - 8}
        label={copy.lane}
        role="store"
        chipWidth={44}
        fontSize={10}
      />
      {scene.origin.map((request, index) =>
        request.at <= now ? (
          <line
            key={index}
            x1={x(request.at)}
            x2={x(request.at)}
            y1={LANE_Y - 6}
            y2={LANE_Y + 6}
            stroke={request.isOk ? "#1d1f23" : STATE.fail.strong}
            strokeWidth={1.2}
          />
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
      <Label x={X0} y={AXIS_Y + 10} size={9} mono>
        0
      </Label>
      <Label x={X1} y={AXIS_Y + 10} anchor="end" size={9} mono>
        {copy.seconds(secondsLabel(scene.endMs))}
      </Label>

      {ANSWERS.map((answer) => (
        <g key={answer}>
          <rect
            x={LEGEND_X[answer]}
            y={LEGEND_Y - 4}
            width={8}
            height={8}
            fill={answerColor(answer)}
          />
          <Label x={LEGEND_X[answer] + 11} y={LEGEND_Y} anchor="start" size={9}>
            {copy.legend[answer]}
          </Label>
        </g>
      ))}
      {ended ? (
        <Label
          x={WIDTH - 8}
          y={FOOT_Y}
          anchor="end"
          size={11.5}
          weight={700}
          tone={isBad(scene) ? "fail" : "probe"}
        >
          {outcomeText(scene, copy)}
        </Label>
      ) : null}
    </Diagram>
  );
}
