import { COPY } from "@/entities/pattern/catalog/online-ddl/copy";
import {
  engineOf,
  outcomeOf,
  rowsOf,
  runEnd,
  runTimeAt,
  type Params,
} from "@/entities/pattern/catalog/online-ddl/simulation";
import {
  captionAt,
  endText,
  formatMs,
  rowMarks,
  rowSpans,
  updateDoneMs,
} from "@/entities/pattern/catalog/online-ddl/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { TimeAxis, TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 180;
const ROW_Y = [60, 108];
const HOLD_MS = 2_200;

/** How long a recorded run plays: at least 4 s, at most 7 s. */
export function playMsOf(runMs: number): number {
  return Math.round(Math.min(7_000, Math.max(4_000, runMs * 1.2)));
}

function ticksOf(runMs: number): number[] {
  const step = runMs > 3_000 ? 1_000 : runMs > 600 ? 500 : 100;
  const ticks: number[] = [];
  for (let ms = 0; ms <= runMs; ms += step) ticks.push(ms);
  return ticks;
}

/**
 * One recorded run looping like the card thumbnail, at about twice its size: the schema change
 * and an UPDATE from another session on one time axis, amber while the UPDATE waits for the DDL,
 * the UPDATE's time beside it, and a caption for the latest event.
 */
export function OnlineDdlScene({ params }: { readonly params: Params }) {
  const copy = COPY[useLocale()];
  const rows = rowsOf(params);
  const runMs = runEnd(params);
  const playMs = playMsOf(runMs);
  const loop = useLoopTime(playMs + HOLD_MS, playMs + HOLD_MS - 1);
  const t = runTimeAt(loop, runMs, playMs);
  const ended = loop >= playMs;
  const scale: TimeScale = { x: 16, w: 262, maxMs: runMs * 1.02 };
  const done = updateDoneMs(params, t);
  const waiting = rows[1].spans.some(
    (span) => span.activity === "waiting" && t >= span.from && t < span.to,
  );
  const labels = [
    copy.rows[params.scenario],
    params.scenario === "pt-osc-add-column" ? copy.rows.updates : copy.rows.update,
  ];

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={10.5}>
        {copy.observed(engineOf(params.scenario))}
      </Label>
      {rows.map((row, index) => {
        const y = ROW_Y[index] ?? 0;
        const end =
          row.kind === "dml" && done !== null
            ? { text: formatMs(done), tone: outcomeOf(params) === "blocked" ? "block" : "on" }
            : row.kind === "ddl" && t >= row.end
              ? { text: formatMs(row.end - (row.spans[0]?.from ?? 0)), tone: "on" }
              : null;
        return (
          <g key={row.kind}>
            <Label x={8} y={y - 14} anchor="start" size={10.5} tone="on" mono={row.kind === "ddl"}>
              {labels[index]}
            </Label>
            <TimeRow
              scale={scale}
              y={y}
              h={11}
              spans={rowSpans(row, t)}
              marks={rowMarks(row, t)}
              end={end?.text}
              endTone={end?.tone === "block" ? "block" : "on"}
              endSize={10.5}
            />
          </g>
        );
      })}
      {waiting ? (
        <Label x={WIDTH - 8} y={14} anchor="end" size={11} weight={700} tone="block">
          {copy.phases.waiting}
        </Label>
      ) : null}
      <TimeAxis scale={scale} y={128} ticks={ticksOf(runMs)} size={9.5} />
      <Label
        x={WIDTH / 2}
        y={HEIGHT - 12}
        size={11}
        weight={ended ? 700 : 400}
        tone={ended ? "on" : "idle"}
      >
        {ended ? endText(params, copy) : captionAt(params, t, copy)}
      </Label>
    </Diagram>
  );
}
