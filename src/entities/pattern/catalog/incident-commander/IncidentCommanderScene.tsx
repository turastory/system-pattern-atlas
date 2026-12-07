import { COPY } from "@/entities/pattern/catalog/incident-commander/copy";
import { AXIS_MIN, frameAt, runOf } from "@/entities/pattern/catalog/incident-commander/simulation";
import { eventText, rowsOf } from "@/entities/pattern/catalog/incident-commander/stage";
import {
  sceneRunMs,
  MS_PER_MIN,
  type IncidentScene,
} from "@/entities/pattern/catalog/incident-commander/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { MUTED, toneColor, WIRE } from "@/shared/sim/palette";
import { TimeAxis, TimeRow, timeX, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 222;
const SCALE: TimeScale = { x: 56, w: 284, maxMs: AXIS_MIN };
const TOP = 46;
const ROW_GAP = 18;
const ROW_H = 9;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One fixed run of the incident model, looping with no controls: a timeline row per person on
 * one minute axis, filled in as the run plays. Repeated work is amber, a change blue, a change
 * that collided red, answering stakeholders dashed. The caption names the latest event; the
 * ending gives the minute the rollback mitigated the incident.
 */
export function IncidentCommanderScene({ scene }: { readonly scene: IncidentScene }) {
  const copy = COPY[useLocale()];
  const runMs = sceneRunMs(scene);
  const time = useLoopTime(runMs + HOLD_MS, runMs);
  const result = runOf(scene.run);
  const minute = Math.min(time, runMs) / MS_PER_MIN;
  const frame = frameAt(result, minute);
  const rows = rowsOf(result.people, frame);
  const axisY = TOP + rows.length * ROW_GAP - 6;
  const ended = time >= runMs;
  const mitigatedX = result.mitigatedAt === null ? null : timeX(SCALE, result.mitigatedAt);
  const legend = [
    { text: copy.legend.duplicate, tone: "block", dashed: false },
    { text: copy.legend.answer, tone: "on", dashed: true },
    { text: copy.legend.change, tone: "probe", dashed: false },
    { text: copy.legend.conflict, tone: "fail", dashed: false },
  ] as const;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label
        x={12}
        y={16}
        anchor="start"
        size={11}
        mono
        tone={frame.conflicts > 0 ? "fail" : "idle"}
      >
        {copy.conflicts(frame.conflicts)}
      </Label>
      <Label
        x={100}
        y={16}
        anchor="start"
        size={11}
        mono
        tone={frame.duplicateMinutes > 0 ? "block" : "idle"}
      >
        {copy.duplicate(Math.round(frame.duplicateMinutes))}
      </Label>
      <Label
        x={WIDTH - 12}
        y={16}
        anchor="end"
        size={11}
        mono
        tone={frame.mitigated ? "on" : "idle"}
      >
        {copy.minute(Math.floor(minute))}
      </Label>

      {rows.map((row, index) => (
        <g key={row.person}>
          <Label x={SCALE.x - 6} y={TOP + index * ROW_GAP} anchor="end" size={10}>
            {copy.person(row.person)}
          </Label>
          <path
            d={`M${SCALE.x} ${TOP + index * ROW_GAP}H${SCALE.x + SCALE.w}`}
            stroke={WIRE}
            strokeWidth={0.5}
            strokeDasharray="1 3"
          />
          <TimeRow scale={SCALE} y={TOP + index * ROW_GAP} h={ROW_H} spans={row.spans} />
        </g>
      ))}
      {frame.mitigated && mitigatedX !== null ? (
        <path
          d={`M${mitigatedX} ${TOP - 10}V${axisY - 4}`}
          stroke={toneColor("probe")}
          strokeWidth={1.2}
          strokeDasharray="3 2"
        />
      ) : null}
      <TimeAxis
        scale={SCALE}
        y={axisY}
        ticks={[0, 5, 10, 15, 20]}
        format={(m) => copy.minute(m)}
        size={9}
      />

      {legend.map((item, index) => {
        const x = 14 + index * 84;
        const y = HEIGHT - 34;
        return (
          <g key={item.text}>
            {item.dashed ? (
              <path
                d={`M${x} ${y}H${x + 14}`}
                stroke={MUTED}
                strokeWidth={1.3}
                strokeDasharray="3 2.5"
              />
            ) : (
              <rect x={x} y={y - 3.5} width={14} height={7} rx={1.5} fill={toneColor(item.tone)} />
            )}
            <Label x={x + 18} y={y} anchor="start" size={9}>
              {item.text}
            </Label>
          </g>
        );
      })}

      {ended && result.mitigatedAt !== null ? (
        <Label x={WIDTH - 10} y={HEIGHT - 12} anchor="end" size={12} weight={700} tone="probe">
          {copy.mitigatedAt(result.mitigatedAt)}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={HEIGHT - 12} anchor="end" size={11} tone="on">
          {eventText(copy, frame)}
        </Label>
      )}
    </Diagram>
  );
}
