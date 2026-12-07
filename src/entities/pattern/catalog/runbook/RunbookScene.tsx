import { COPY } from "@/entities/pattern/catalog/runbook/copy";
import { RECORDED, RECORDED_ALERT } from "@/entities/pattern/catalog/runbook/recordedRuns";
import { rowsAt, runEndS } from "@/entities/pattern/catalog/runbook/stage";
import { sceneRunMs, type RunbookSceneSpec } from "@/entities/pattern/catalog/runbook/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { MUTED, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { TimeAxis, TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 220;
const TOP = 40;
const ROW_GAP = 20;
const ROW_H = 9;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One recorded run, looping with no controls. `steps`: a row per runbook step on a seconds axis,
 * filled in as the run plays; the ending gives the outcome. `alert`: the rule's condition and the
 * alert state on one axis, and the annotations the firing alert carried.
 */
export function RunbookScene({ scene }: { readonly scene: RunbookSceneSpec }) {
  const copy = COPY[useLocale()];
  const runMs = sceneRunMs(scene);
  const time = useLoopTime(runMs + HOLD_MS, runMs);
  const t = (Math.min(time, runMs) / runMs) * scene.playS;
  const ended = time >= runMs;
  const scale: TimeScale = { x: 84, w: 252, maxMs: scene.axisS };
  const ticks = [0, scene.axisS / 4, scene.axisS / 2, (scene.axisS * 3) / 4, scene.axisS];

  if (scene.kind === "alert") {
    const fired = RECORDED_ALERT.firedAfterMs / 1000;
    const firing = t >= fired;
    return (
      <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
        <Label x={WIDTH - 12} y={16} anchor="end" size={11} mono>
          {copy.seconds(Math.floor(t))}
        </Label>
        <Label x={scale.x - 6} y={TOP} anchor="end" size={10}>
          {copy.alert.condition}
        </Label>
        <TimeRow scale={scale} y={TOP} h={ROW_H} spans={[{ from: 0, to: t, tone: "fail" }]} />
        <Label x={scale.x - 6} y={TOP + ROW_GAP} anchor="end" size={10}>
          {copy.alert.state}
        </Label>
        <TimeRow
          scale={scale}
          y={TOP + ROW_GAP}
          h={ROW_H}
          spans={[
            { from: 0, to: Math.min(t, fired), tone: "block" },
            ...(firing ? [{ from: fired, to: t, tone: "fail" as const }] : []),
          ]}
        />
        <TimeAxis
          scale={scale}
          y={TOP + 2 * ROW_GAP}
          ticks={ticks}
          format={(s) => copy.seconds(s)}
          size={9}
        />
        <g opacity={firing ? 1 : 0.25}>
          <rect
            x={14}
            y={112}
            width={WIDTH - 28}
            height={78}
            rx={4}
            fill="none"
            stroke={firing ? toneColor("fail") : WIRE}
          />
          <Label x={24} y={128} anchor="start" size={11} weight={700}>
            {RECORDED_ALERT.alertname}
          </Label>
          <Label x={24} y={146} anchor="start" size={10} mono>
            {`severity: ${RECORDED_ALERT.severity}`}
          </Label>
          <Label x={24} y={164} anchor="start" size={9} mono tone={firing ? "probe" : "idle"}>
            runbook_url:
          </Label>
          <Label x={24} y={178} anchor="start" size={8} mono tone={firing ? "probe" : "idle"}>
            {RECORDED_ALERT.runbookUrl.replace("https://", "")}
          </Label>
        </g>
        <Label
          x={WIDTH - 10}
          y={HEIGHT - 14}
          anchor="end"
          size={12}
          weight={700}
          tone={firing ? "fail" : "block"}
        >
          {firing ? copy.alert.firedAt(Math.round(fired * 10) / 10) : copy.alert.pending}
        </Label>
      </Diagram>
    );
  }

  const run = RECORDED[scene.run];
  const rows = rowsAt(run, t);
  const axisY = TOP + rows.length * ROW_GAP + (scene.errorsRow ? ROW_GAP : 0) - 6;
  const outcome =
    run.outcome === "fixed"
      ? copy.outcome.fixed(Math.round(runEndS(run) * 10) / 10)
      : run.outcome === "stopped"
        ? copy.outcome.stopped()
        : copy.outcome.resolved_as_false_alarm(RECORDED_ALERT.errorRateAfterFalseAlarm);
  const legend: { text: string; tone: Tone; dashed: boolean }[] = [
    ...(run.steps.some((step) => step.operatorS > 0)
      ? [{ text: copy.legend.operator, tone: "on" as const, dashed: true }]
      : []),
    { text: copy.legend.command, tone: "on", dashed: false },
    { text: copy.legend.wait, tone: "probe", dashed: false },
  ];

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={WIDTH - 12} y={16} anchor="end" size={11} mono>
        {copy.seconds(Math.floor(t))}
      </Label>
      {rows.map((row, index) => {
        const y = TOP + index * ROW_GAP;
        const note = row.done ? copy.status[row.status] : "";
        return (
          <g key={row.id} opacity={row.status === "skipped" ? 0.4 : 1}>
            <Label x={scale.x - 6} y={y} anchor="end" size={10}>
              {copy.step[row.id]}
            </Label>
            <TimeRow
              scale={scale}
              y={y}
              h={ROW_H}
              spans={row.spans}
              end={note || undefined}
              endTone={row.status === "fail" ? "fail" : "block"}
              endSize={9}
            />
          </g>
        );
      })}
      {scene.errorsRow ? (
        <g>
          <Label x={scale.x - 6} y={TOP + rows.length * ROW_GAP} anchor="end" size={10} tone="fail">
            {copy.errorsRow}
          </Label>
          <TimeRow
            scale={scale}
            y={TOP + rows.length * ROW_GAP}
            h={4}
            spans={[{ from: 0, to: t, tone: "fail", style: "thin" }]}
          />
        </g>
      ) : null}
      <TimeAxis scale={scale} y={axisY} ticks={ticks} format={(s) => copy.seconds(s)} size={9} />

      {legend.map((item, index) => {
        const x = 14 + index * 110;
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
              <rect
                x={x}
                y={y - 3.5}
                width={14}
                height={7}
                rx={1.5}
                fill={item.tone === "on" ? "#c9ccd1" : toneColor(item.tone)}
              />
            )}
            <Label x={x + 18} y={y} anchor="start" size={9}>
              {item.text}
            </Label>
          </g>
        );
      })}
      {ended ? (
        <Label
          x={WIDTH - 10}
          y={HEIGHT - 12}
          anchor="end"
          size={12}
          weight={700}
          tone={run.outcome === "fixed" ? "probe" : run.outcome === "stopped" ? "block" : "fail"}
        >
          {outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
