import { COPY } from "@/entities/pattern/catalog/request-coalescing/copy";
import {
  count,
  RC_RUNS,
  runTimeAt,
  SCENE_TIMING,
  type Answer,
  type RcRun,
  type SceneId,
} from "@/entities/pattern/catalog/request-coalescing/simulation";
import {
  answerColor,
  axisLabel,
  callColor,
  rowY,
  timeX,
} from "@/entities/pattern/catalog/request-coalescing/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 236;
const X0 = 62;
const X1 = 340;
const ROWS_TOP = 40;
const ROWS_BOTTOM = 136;
const CALLS_TOP = 152;
const CALLS_BOTTOM = 176;
const AXIS_Y = 190;
const LEGEND_Y = 214;
const FOOT_Y = 229;
const ANSWERS: readonly Answer[] = ["own", "joined", "error"];
const LEGEND_X: Record<"ko" | "en", Record<Answer, number>> = {
  ko: { own: 8, joined: 72, error: 116 },
  en: { own: 8, joined: 70, error: 124 },
};
const BAD: readonly SceneId[] = ["none", "slowLeader", "error"];

function outcomeText(scene: RcRun, copy: (typeof COPY)["ko" | "en"]): string {
  if (scene.id === "error") return copy.outcome.errors(count(scene.requests, "error"));
  if (scene.id === "slowLeader" || scene.id === "maxAge")
    return copy.outcome.slow(scene.requests.filter((request) => request.latency >= 1000).length);
  return copy.outcome.calls(scene.calls.length);
}

/** One chapter's scene: each request as a line from send to answer, above the origin's calls. */
export function RequestCoalescingScene({ scene: id }: { readonly scene: SceneId }) {
  const locale = useLocale();
  const copy = COPY[locale];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const scene = RC_RUNS[id];
  const now = runTimeAt(scene, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const x = (at: number) => timeX(scene.endMs, at, X0, X1);
  const callsNow = scene.calls.filter((call) => call.from <= now).length;
  const end = axisLabel(scene.endMs);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>
      <Label x={X1} y={27} anchor="end" size={10} mono weight={650} tone="on">
        {copy.calls(callsNow)}
      </Label>

      <Label x={X0 - 6} y={(ROWS_TOP + ROWS_BOTTOM) / 2} anchor="end" size={9.5}>
        {copy.requests(scene.requests.length)}
      </Label>
      {scene.requests.map((request, index) => {
        if (request.sent > now) return null;
        const waited = Math.min(request.latency, now - request.sent);
        const isAnswered = waited >= request.latency;
        const y = rowY(index, scene.requests.length, ROWS_TOP, ROWS_BOTTOM, 2.6);
        return (
          <line
            key={index}
            x1={x(request.sent)}
            x2={Math.max(x(request.sent + waited), x(request.sent) + 1)}
            y1={y}
            y2={y}
            stroke={isAnswered ? answerColor(request.answer) : FAINT}
            strokeWidth={1.6}
          />
        );
      })}

      <Label x={X0 - 6} y={(CALLS_TOP + CALLS_BOTTOM) / 2} anchor="end" size={9.5}>
        {copy.lane}
      </Label>
      <line x1={X0} x2={X1} y1={CALLS_BOTTOM + 4} y2={CALLS_BOTTOM + 4} stroke={WIRE} />
      {scene.calls.map((call, index) => {
        if (call.from > now) return null;
        const y = rowY(index, scene.calls.length, CALLS_TOP, CALLS_BOTTOM, 3.5);
        return (
          <line
            key={index}
            x1={x(call.from)}
            x2={Math.max(x(Math.min(call.to, now)), x(call.from) + 1)}
            y1={y}
            y2={y}
            stroke={call.to <= now ? callColor(call.isOk) : FAINT}
            strokeWidth={1.4}
          />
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
        {`${end.value}${copy.unit[end.unit]}`}
      </Label>

      {ANSWERS.map((answer) => (
        <g key={answer}>
          <rect
            x={LEGEND_X[locale][answer]}
            y={LEGEND_Y - 4}
            width={8}
            height={8}
            fill={answerColor(answer)}
          />
          <Label x={LEGEND_X[locale][answer] + 11} y={LEGEND_Y} anchor="start" size={9}>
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
          tone={BAD.includes(id) ? "fail" : "probe"}
        >
          {outcomeText(scene, copy)}
        </Label>
      ) : null}
    </Diagram>
  );
}
