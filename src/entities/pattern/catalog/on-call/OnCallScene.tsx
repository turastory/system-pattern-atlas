import { COPY } from "@/entities/pattern/catalog/on-call/copy";
import { MONTH, pagesUntil, runOf } from "@/entities/pattern/catalog/on-call/simulation";
import {
  cellOf,
  NIGHT_ROWS,
  PAGES_PER_CELL,
  toneOf,
} from "@/entities/pattern/catalog/on-call/stage";
import { MS_PER_DAY, type OnCallSceneSpec } from "@/entities/pattern/catalog/on-call/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { STATE, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import { PAGE_BUDGET_PER_SHIFT } from "@/snippets/on-call/oncall";

const WIDTH = 352;
const HEIGHT = 232;
const X0 = 44;
const DAY_W = 10;
const TOP = 36;
const HOUR_H = 5;
const GRID_H = 24 * HOUR_H;
/** Width of one page's tick: a cell holds up to PAGES_PER_CELL ticks side by side. */
const TICK_STEP = (DAY_W - 2) / PAGES_PER_CELL;
/** How long the finished month stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One month of the on-call model, filling day by day with no controls. `grid`: a tick per page
 * at its day and Seoul hour, side by side when pages share an hour, red when it landed in the
 * night of the person paged. `shifts`: a bar
 * per 12-hour shift against the page budget. The counters sit above, the outcome below.
 */
export function OnCallScene({ scene }: { readonly scene: OnCallSceneSpec }) {
  const copy = COPY[useLocale()];
  const runMs = MONTH.days * MS_PER_DAY;
  const time = useLoopTime(runMs + HOLD_MS, runMs);
  const day = Math.min(time, runMs) / MS_PER_DAY;
  const ended = time >= runMs;
  const run = runOf(scene.run);
  const shown = pagesUntil(run, day);
  const night = shown.filter((page) => page.night).length;
  const shiftMin = 12 * 60;
  const shifts = run.load.perShift;
  const shiftsShown = Math.min(shifts.length, Math.floor((day * 24 * 60) / shiftMin) + 1);
  const overShown = shifts.slice(0, shiftsShown).filter((n) => n > PAGE_BUDGET_PER_SHIFT).length;
  const bottom = TOP + GRID_H;
  const slots = new Map<number, number>();

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={11} mono tone="on">
        {copy.pages(shown.length)}
      </Label>
      {scene.view === "grid" ? (
        <Label x={110} y={16} anchor="start" size={11} mono tone={night > 0 ? "fail" : "idle"}>
          {copy.night(night)}
        </Label>
      ) : (
        <Label x={110} y={16} anchor="start" size={11} mono tone={overShown > 0 ? "fail" : "idle"}>
          {copy.over(overShown)}
        </Label>
      )}
      <Label x={WIDTH - 12} y={16} anchor="end" size={11} mono>
        {copy.dayN(Math.min(MONTH.days, Math.floor(day) + 1))}
      </Label>

      {scene.view === "grid" ? (
        <g>
          {NIGHT_ROWS.map(([from, to]) => (
            <rect
              key={from}
              x={X0}
              y={TOP + from * HOUR_H}
              width={MONTH.days * DAY_W}
              height={(to - from) * HOUR_H}
              fill={STATE.fail.soft}
              opacity={0.45}
            />
          ))}
          <rect
            x={X0}
            y={TOP}
            width={MONTH.days * DAY_W}
            height={GRID_H}
            fill="none"
            stroke={WIRE}
            strokeWidth={0.6}
          />
          {[0, 6, 12, 18, 23].map((h) => (
            <Label key={h} x={X0 - 5} y={TOP + h * HOUR_H + HOUR_H / 2} anchor="end" size={8}>
              {copy.hour(h)}
            </Label>
          ))}
          {shown.map((page, index) => {
            const cell = cellOf(page);
            if (cell.day >= MONTH.days) return null;
            const key = cell.day * 24 + cell.hour;
            const slot = slots.get(key) ?? 0;
            slots.set(key, slot + 1);
            return (
              <rect
                key={index}
                x={X0 + cell.day * DAY_W + 1 + slot * TICK_STEP}
                y={TOP + cell.hour * HOUR_H + 0.5}
                width={TICK_STEP - 0.2}
                height={HOUR_H - 1}
                fill={toneColor(toneOf(page))}
              />
            );
          })}
        </g>
      ) : (
        <g>
          <rect
            x={X0}
            y={TOP}
            width={MONTH.days * DAY_W}
            height={GRID_H}
            fill="none"
            stroke={WIRE}
            strokeWidth={0.6}
          />
          {shifts.slice(0, shiftsShown).map((count, index) => {
            const w = (MONTH.days * DAY_W) / shifts.length;
            const h = Math.min(GRID_H, count * 7);
            return (
              <rect
                key={index}
                x={X0 + index * w + 0.6}
                y={bottom - h}
                width={w - 1.2}
                height={h}
                fill={toneColor(count > PAGE_BUDGET_PER_SHIFT ? "fail" : "on")}
              />
            );
          })}
          <path
            d={`M${X0} ${bottom - PAGE_BUDGET_PER_SHIFT * 7}H${X0 + MONTH.days * DAY_W}`}
            stroke={toneColor("probe")}
            strokeWidth={1}
            strokeDasharray="3 2"
          />
          <Label
            x={X0 - 5}
            y={bottom - PAGE_BUDGET_PER_SHIFT * 7}
            anchor="end"
            size={8}
            tone="probe"
          >
            {copy.budget}
          </Label>
          <Label x={X0 - 5} y={TOP + 4} anchor="end" size={8}>
            {String(Math.floor(GRID_H / 7))}
          </Label>
        </g>
      )}
      {[1, 10, 20, 30].map((d) => (
        <Label key={d} x={X0 + (d - 0.5) * DAY_W} y={bottom + 11} size={8}>
          {copy.day(d)}
        </Label>
      ))}

      {scene.view === "grid" ? (
        (
          [
            { text: copy.legend.night, tone: "fail" },
            { text: copy.legend.day, tone: "on" },
            ...(scene.run === "followTheSun" ? [{ text: copy.legend.other, tone: "probe" }] : []),
          ] as { text: string; tone: Tone }[]
        ).map((item, index) => {
          const x = 14 + index * 92;
          const y = HEIGHT - 38;
          return (
            <g key={item.text}>
              <rect x={x} y={y - 3.5} width={10} height={7} rx={1.5} fill={toneColor(item.tone)} />
              <Label x={x + 14} y={y} anchor="start" size={9}>
                {item.text}
              </Label>
            </g>
          );
        })
      ) : (
        <Label x={14} y={HEIGHT - 38} anchor="start" size={9}>
          {copy.shiftAxis}
        </Label>
      )}

      {ended ? (
        <Label
          x={WIDTH - 10}
          y={HEIGHT - 14}
          anchor="end"
          size={12}
          weight={700}
          tone={scene.view === "grid" && run.load.nightPages === 0 ? "probe" : "on"}
        >
          {scene.view === "grid"
            ? copy.outcome(run.load.pages, run.load.nightPages)
            : copy.outcomeShifts(run.load.shiftsOverBudget, shifts.length)}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={HEIGHT - 14} anchor="end" size={10} tone="idle">
          {" "}
        </Label>
      )}
    </Diagram>
  );
}
