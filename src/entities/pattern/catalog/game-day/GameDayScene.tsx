import { COPY } from "@/entities/pattern/catalog/game-day/copy";
import { experimentOf, frameAt } from "@/entities/pattern/catalog/game-day/simulation";
import {
  ACTION_TONE,
  alertSpan,
  columnsAt,
  eventText,
  verdictText,
} from "@/entities/pattern/catalog/game-day/stage";
import {
  MS_PER_S,
  sceneRunMs,
  type GameDayScene as Scene,
} from "@/entities/pattern/catalog/game-day/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, toneColor } from "@/shared/sim/palette";
import { Deadline, TimeAxis, TimeRow, timeX, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 196;
const BARS_TOP = 36;
const BARS_H = 38;
const ALERT_Y = 104;
const ACTION_Y = 136;
const AXIS_Y = 150;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One recorded experiment, looping with no controls: the users' requests per second (grey ok,
 * red failed), the alert under test (amber pending, red firing), and the runner's actions (blue
 * the injection, grey the runbook step or the revert, red the abort) on one axis of seconds since
 * the load started. The dashed line is the hypothesis's deadline for the page. The caption names
 * the latest event; the ending gives the verdict. A plan scene draws only what the hypothesis
 * expects: the injection, the revert and the window the alert should fire in.
 */
export function GameDayScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const run = experimentOf(scene.run);
  const runMs = sceneRunMs(scene);
  const time = useLoopTime(runMs + HOLD_MS, runMs);
  const t = Math.min(time, runMs) / MS_PER_S;
  const ended = time >= runMs;
  const plan = scene.kind === "plan";
  const scale: TimeScale = { x: 14, w: WIDTH - 34, maxMs: run.seconds };
  const frame = frameAt(run, t);
  const columns = plan ? [] : columnsAt(run, t);
  const step = scale.w / run.seconds;
  const deadline = run.injectAt + run.withinS;
  const actions = run.actions.filter(
    (action) => action.at <= t && (!plan || action.kind === "inject" || action.kind === "revert"),
  );
  const tickEvery = run.seconds > 90 ? 30 : 15;
  const ticks = Array.from(
    { length: Math.floor(run.seconds / tickEvery) + 1 },
    (_, i) => i * tickEvery,
  );

  const caption = plan
    ? ended
      ? copy.planEnd(run.alert, run.withinS)
      : actions.length > 0
        ? copy.event[actions.at(-1)?.kind ?? "inject"]
        : ""
    : ended
      ? verdictText(copy, run)
      : eventText(copy, frame);
  const captionTone = ended && !plan ? (run.verdict === "pass" ? "probe" : "fail") : "on";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={11} weight={600} tone="on">
        {plan ? copy.plan : copy.run[run.run]}
      </Label>
      <Label x={WIDTH - 12} y={14} anchor="end" size={11} mono>
        {copy.seconds(Math.floor(t))}
      </Label>

      <Label x={12} y={BARS_TOP - 8} anchor="start" size={9.5}>
        {copy.users}
      </Label>
      {plan ? null : (
        <Label
          x={WIDTH - 12}
          y={BARS_TOP - 8}
          anchor="end"
          size={9.5}
          mono
          tone={frame.failed > 0 ? "fail" : "idle"}
        >
          {copy.failed(frame.failed)}
        </Label>
      )}
      <rect x={scale.x} y={BARS_TOP} width={scale.w} height={BARS_H} fill={GRID} opacity={0.35} />
      {columns.map((column) => {
        const x = scale.x + column.second * step;
        const failedH = column.failed * BARS_H;
        return (
          <g key={column.second}>
            <rect
              x={x}
              y={BARS_TOP + failedH}
              width={Math.max(0.6, step - 0.3)}
              height={BARS_H - failedH}
              fill="#c9ccd1"
            />
            {failedH > 0 ? (
              <rect
                x={x}
                y={BARS_TOP}
                width={Math.max(0.6, step - 0.3)}
                height={failedH}
                fill={toneColor("fail")}
              />
            ) : null}
          </g>
        );
      })}

      <Label x={12} y={ALERT_Y - 14} anchor="start" size={9.5}>
        {copy.alert(run.alert)}
      </Label>
      <path
        d={`M${scale.x} ${ALERT_Y}H${scale.x + scale.w}`}
        stroke={GRID}
        strokeWidth={0.8}
        strokeDasharray="1 3"
      />
      {plan ? (
        t >= run.injectAt ? (
          <TimeRow
            scale={scale}
            y={ALERT_Y}
            h={9}
            spans={[
              { from: run.injectAt, to: Math.min(t, deadline), tone: "probe", style: "dashed" },
            ]}
          />
        ) : null
      ) : (
        <TimeRow scale={scale} y={ALERT_Y} h={9} spans={frame.spans.map(alertSpan)} />
      )}

      <Label x={12} y={ACTION_Y - 12} anchor="start" size={9.5}>
        {copy.actions}
      </Label>
      {actions.map((action) => {
        const x = timeX(scale, action.at);
        return (
          <g key={`${action.kind}-${action.at}`}>
            <path
              d={`M${x} ${ACTION_Y - 5}V${ACTION_Y + 5}`}
              stroke={toneColor(ACTION_TONE[action.kind])}
              strokeWidth={2.2}
            />
            <circle cx={x} cy={ACTION_Y - 6} r={2.4} fill={toneColor(ACTION_TONE[action.kind])} />
          </g>
        );
      })}

      {deadline <= run.seconds ? (
        <Deadline
          scale={scale}
          at={deadline}
          y1={BARS_TOP + BARS_H + 6}
          y2={ACTION_Y + 6}
          tone={ended && !plan && run.verdict === "fail" ? "fail" : "on"}
        />
      ) : null}
      {deadline <= run.seconds ? (
        <Label x={timeX(scale, deadline) + 4} y={ALERT_Y - 14} anchor="start" size={9} mono>
          {copy.deadline}
        </Label>
      ) : null}

      <TimeAxis scale={scale} y={AXIS_Y} ticks={ticks} format={(s) => copy.seconds(s)} size={9} />

      <Label
        x={12}
        y={HEIGHT - 12}
        anchor="start"
        size={ended ? 12 : 11}
        weight={ended ? 700 : 400}
        tone={captionTone}
      >
        {caption}
      </Label>
    </Diagram>
  );
}
