import { COPY } from "@/entities/pattern/catalog/blameless-postmortem/copy";
import {
  followUpOf,
  INCIDENT,
  incidentAt,
  RECURRENCE_WEEK,
  WEEKS,
} from "@/entities/pattern/catalog/blameless-postmortem/simulation";
import {
  EVENT_TONE,
  itemLabel,
  itemRows,
  outcomeText,
  weekCaption,
} from "@/entities/pattern/catalog/blameless-postmortem/stage";
import {
  sceneRunMs,
  MS_PER_S,
  MS_PER_WEEK,
  type PostmortemScene,
} from "@/entities/pattern/catalog/blameless-postmortem/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, MUTED, toneColor } from "@/shared/sim/palette";
import { TimeAxis, TimeRow, timeX, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One chapter's run, looping with no controls. An incident scene replays the recorded incident:
 * the users' requests per second (grey ok, red failed) and the timeline marks (blue the push,
 * amber the alert pending, red firing, grey the rollback). A follow-up scene plays the action
 * items over eight weeks: a solid bar for a closed item, a dashed line for an open one, the
 * first incident in week 0 and the same trigger again in week 6.
 */
export function BlamelessPostmortemScene({ scene }: { readonly scene: PostmortemScene }) {
  const runMs = sceneRunMs(scene);
  const time = useLoopTime(runMs + HOLD_MS, runMs);
  const elapsed = Math.min(time, runMs);
  const ended = time >= runMs;
  return scene.kind === "incident" ? (
    <IncidentView t={elapsed / MS_PER_S} ended={ended} />
  ) : (
    <FollowUpView variant={scene.variant} week={elapsed / MS_PER_WEEK} ended={ended} />
  );
}

function IncidentView({ t, ended }: { readonly t: number; readonly ended: boolean }) {
  const copy = COPY[useLocale()].incident;
  const height = 176;
  const scale: TimeScale = { x: 14, w: WIDTH - 34, maxMs: INCIDENT.seconds };
  const step = scale.w / INCIDENT.seconds;
  const top = 36;
  const barsH = 40;
  const marksY = 106;
  const frame = incidentAt(t);
  const shown = INCIDENT.events.filter((event) => event.at <= t);
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={11} weight={600} tone="on">
        {copy.title}
      </Label>
      <Label x={WIDTH - 12} y={14} anchor="end" size={11} mono>
        {copy.seconds(Math.floor(t))}
      </Label>
      <Label x={12} y={top - 8} anchor="start" size={9.5}>
        {copy.users}
      </Label>
      <Label
        x={WIDTH - 12}
        y={top - 8}
        anchor="end"
        size={9.5}
        mono
        tone={frame.failed > 0 ? "fail" : "idle"}
      >
        {copy.failed(frame.failed)}
      </Label>
      <rect x={scale.x} y={top} width={scale.w} height={barsH} fill={GRID} opacity={0.35} />
      {INCIDENT.ok.slice(0, Math.floor(t)).map((ok, second) => {
        const failed = INCIDENT.failed[second] ?? 0;
        const share = ok + failed === 0 ? 0 : failed / (ok + failed);
        const x = scale.x + second * step;
        return (
          <g key={second}>
            <rect
              x={x}
              y={top + share * barsH}
              width={Math.max(0.6, step - 0.3)}
              height={(1 - share) * barsH}
              fill="#c9ccd1"
            />
            {share > 0 ? (
              <rect
                x={x}
                y={top}
                width={Math.max(0.6, step - 0.3)}
                height={share * barsH}
                fill={toneColor("fail")}
              />
            ) : null}
          </g>
        );
      })}
      <Label x={12} y={marksY - 14} anchor="start" size={9.5}>
        {copy.timeline}
      </Label>
      <path
        d={`M${scale.x} ${marksY}H${scale.x + scale.w}`}
        stroke={GRID}
        strokeWidth={0.8}
        strokeDasharray="1 3"
      />
      {shown.map((event) => {
        const x = timeX(scale, event.at);
        return (
          <g key={`${event.kind}-${event.at}`}>
            <path
              d={`M${x} ${marksY - 6}V${marksY + 6}`}
              stroke={toneColor(EVENT_TONE[event.kind])}
              strokeWidth={2.2}
            />
            <circle cx={x} cy={marksY - 7} r={2.4} fill={toneColor(EVENT_TONE[event.kind])} />
          </g>
        );
      })}
      <TimeAxis
        scale={scale}
        y={marksY + 14}
        ticks={[0, 30, 60, 90, 120, 150]}
        format={(s) => copy.seconds(s)}
        size={9}
      />
      <Label
        x={12}
        y={height - 12}
        anchor="start"
        size={ended ? 11.5 : 11}
        weight={ended ? 700 : 400}
        tone={ended ? "fail" : "on"}
      >
        {ended
          ? copy.end(INCIDENT.failedTotal, INCIDENT.requests, INCIDENT.detectS)
          : frame.last
            ? copy.event[frame.last.kind]
            : ""}
      </Label>
    </Diagram>
  );
}

function FollowUpView({
  variant,
  week,
  ended,
}: {
  readonly variant: Parameters<typeof followUpOf>[0];
  readonly week: number;
  readonly ended: boolean;
}) {
  const copy = COPY[useLocale()];
  const followUp = followUpOf(variant);
  const rows = itemRows(followUp, week);
  const rowGap = 18;
  const firstRow = 64;
  const itemsBottom = firstRow + Math.max(1, rows.length) * rowGap;
  const axisY = itemsBottom - 4;
  const height = axisY + 54;
  const scale: TimeScale = { x: 128, w: WIDTH - 146, maxMs: WEEKS };
  const incidentY = 38;
  const reached = week >= RECURRENCE_WEEK;
  const counts = followUp.byWeek[Math.min(WEEKS, Math.floor(week))];
  const recurrenceTone = followUp.blocked ? "probe" : "fail";

  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={11} weight={600} tone="on">
        {copy.variant[variant]}
      </Label>
      <Label x={WIDTH - 12} y={14} anchor="end" size={11} mono>
        {copy.week(Math.floor(week))}
      </Label>

      <Label x={scale.x - 8} y={incidentY} anchor="end" size={10}>
        {copy.incidents}
      </Label>
      <circle cx={timeX(scale, 0)} cy={incidentY} r={5} fill={toneColor("fail")} />
      <Label x={timeX(scale, 0) + 9} y={incidentY} anchor="start" size={9.5} mono tone="fail">
        {copy.failed(INCIDENT.failedTotal)}
      </Label>
      <path
        d={`M${timeX(scale, RECURRENCE_WEEK)} ${incidentY + 9}V${axisY}`}
        stroke={MUTED}
        strokeWidth={0.8}
        strokeDasharray="3 3"
      />
      {reached ? (
        followUp.blocked ? (
          <g>
            <rect
              x={timeX(scale, RECURRENCE_WEEK) - 5}
              y={incidentY - 5}
              width={10}
              height={10}
              rx={2}
              fill={toneColor(recurrenceTone)}
            />
            <Label
              x={timeX(scale, RECURRENCE_WEEK) + 9}
              y={incidentY}
              anchor="start"
              size={9.5}
              tone="probe"
            >
              {copy.blocked}
            </Label>
          </g>
        ) : (
          <g>
            <circle
              cx={timeX(scale, RECURRENCE_WEEK)}
              cy={incidentY}
              r={followUp.recurrenceFailed < INCIDENT.failedTotal ? 3.5 : 5}
              fill={toneColor("fail")}
            />
            <Label
              x={timeX(scale, RECURRENCE_WEEK) + 9}
              y={incidentY}
              anchor="start"
              size={9.5}
              mono
              tone="fail"
            >
              {copy.failed(
                followUp.recurrenceFailed < INCIDENT.failedTotal
                  ? Math.round(followUp.recurrenceFailed / 10) * 10
                  : followUp.recurrenceFailed,
              )}
            </Label>
          </g>
        )
      ) : null}

      {rows.length === 0 ? (
        <Label x={scale.x} y={firstRow} anchor="start" size={10}>
          {copy.noItems}
        </Label>
      ) : (
        rows.map((row, index) => {
          const y = firstRow + index * rowGap;
          return (
            <g key={row.item.id}>
              <Label x={scale.x - 8} y={y} anchor="end" size={10} tone={row.closed ? "idle" : "on"}>
                {itemLabel(copy, row.item)}
              </Label>
              <TimeRow
                scale={scale}
                y={y}
                h={8}
                spans={[
                  row.closed
                    ? { from: 0, to: row.to, tone: "on" }
                    : { from: 0, to: row.to, tone: "block", style: "dashed" },
                ]}
              />
              {row.closed ? (
                <circle cx={timeX(scale, row.to)} cy={y} r={3} fill={toneColor("probe")} />
              ) : null}
            </g>
          );
        })
      )}

      <TimeAxis
        scale={scale}
        y={axisY}
        ticks={Array.from({ length: WEEKS + 1 }, (_, w) => w)}
        format={(w) => copy.week(w)}
        size={9}
      />
      {rows.length > 0 && counts ? (
        <Label x={12} y={axisY + 9} anchor="start" size={9.5} mono>
          {copy.counts(counts.open, counts.closed)}
        </Label>
      ) : null}
      <Label
        x={12}
        y={height - 12}
        anchor="start"
        size={ended ? 11.5 : 11}
        weight={ended ? 700 : 400}
        tone={ended ? recurrenceTone : "on"}
      >
        {ended ? outcomeText(copy, followUp) : weekCaption(copy, followUp, week)}
      </Label>
    </Diagram>
  );
}
