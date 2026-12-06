import { COPY } from "@/entities/pattern/catalog/cache-eviction/copy";
import {
  barsShown,
  EVICTION_RUNS,
  percent,
  SCENE_TIMING,
  type EvictionRun,
  type SceneId,
} from "@/entities/pattern/catalog/cache-eviction/simulation";
import {
  barHeight,
  barX,
  isAfterScan,
  RATIO_CEIL,
  slotWidth,
} from "@/entities/pattern/catalog/cache-eviction/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 228;
const X0 = 44;
const X1 = 340;
const BASE_Y = 172;
const CHART_H = 112;
const HOT_Y = 202;
const FOOT_Y = 220;
const GRID_RATIOS = [0.4, 0.6, 0.8] as const;

/** A bar's colour: grey, or red for the window right after a scan that lost hits. */
function barFill(run: EvictionRun, index: number): string {
  const window = run.windows[index]!;
  const before = run.windows[index - 1];
  if (isAfterScan(run, index) && before && window.ratio < before.ratio - 0.05)
    return STATE.fail.strong;
  return "#c9ccd1";
}

/** Refused writes, or a scan that left fewer than half of the top keys cached. */
function isBadOutcome(run: EvictionRun): boolean {
  if (run.id === "noeviction") return true;
  return run.hot !== undefined && run.hot.after < run.hot.before / 2;
}

function outcomeText(run: EvictionRun, copy: (typeof COPY)["ko" | "en"]): string {
  if (run.id === "noeviction") return copy.outcome.refused(run.refused);
  if (run.scanBefore !== undefined)
    return copy.outcome.afterScan(percent(run.windows[run.scanBefore]!.ratio));
  return copy.outcome.ratio(percent(run.ratio));
}

/** One chapter's scene: a recorded run's hit ratio per 5000 reads, one bar per window. */
export function CacheEvictionScene({ scene: id }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const run = EVICTION_RUNS[id];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const shown = barsShown(run.windows.length, elapsed, SCENE_TIMING.playMs);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const last = run.windows[shown - 1]!;
  const slot = slotWidth(run, X0, X1);
  const barW = slot * 0.72;
  const y = (ratio: number) => BASE_Y - barHeight(ratio, CHART_H);
  const isPastScan = run.scanBefore !== undefined && shown > run.scanBefore;
  const isRefusing = run.id === "noeviction";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>
      <Label
        x={X1}
        y={30}
        anchor="end"
        size={10}
        mono
        weight={650}
        tone={isRefusing && last.refused > 0 ? "fail" : "on"}
      >
        {isRefusing ? copy.refused(last.refused) : copy.evicted(last.evicted)}
      </Label>

      {GRID_RATIOS.map((ratio) => (
        <g key={ratio}>
          <line x1={X0} x2={X1} y1={y(ratio)} y2={y(ratio)} stroke={GRID} strokeWidth={0.8} />
          <Label x={X0 - 6} y={y(ratio)} anchor="end" size={9} mono>
            {`${Math.round(ratio * 100)}%`}
          </Label>
        </g>
      ))}
      <Label x={X0 - 6} y={y(RATIO_CEIL) - 8} anchor="end" size={9}>
        {copy.axis.ratio}
      </Label>

      {run.scanBefore !== undefined && isPastScan ? (
        <g>
          <rect
            x={barX(run, run.scanBefore, X0, X1) - slot}
            y={BASE_Y - CHART_H}
            width={slot}
            height={CHART_H}
            fill={STATE.block.soft}
          />
          <Label
            x={barX(run, run.scanBefore, X0, X1) - slot / 2}
            y={BASE_Y - CHART_H - 9}
            size={9}
            mono
            weight={650}
            tone="block"
          >
            {copy.scan}
          </Label>
        </g>
      ) : null}

      {run.windows.slice(0, shown).map((window, index) => (
        <rect
          key={index}
          x={barX(run, index, X0, X1) + (slot - barW) / 2}
          y={y(window.ratio)}
          width={barW}
          height={BASE_Y - y(window.ratio)}
          fill={barFill(run, index)}
        />
      ))}

      <line x1={X0} x2={X1} y1={BASE_Y} y2={BASE_Y} stroke={WIRE} strokeWidth={1} />
      <Label x={X0} y={BASE_Y + 12} anchor="start" size={9} mono>
        0
      </Label>
      <Label x={X1} y={BASE_Y + 12} anchor="end" size={9} mono>
        {copy.axis.reads}
      </Label>

      {run.hot && isPastScan ? (
        <Label
          x={8}
          y={HOT_Y}
          anchor="start"
          size={10}
          mono
          weight={650}
          tone={run.hot.after < run.hot.before / 2 ? "fail" : "on"}
        >
          {copy.hot(run.hot.after)}
        </Label>
      ) : null}
      {ended ? (
        <Label
          x={WIDTH - 8}
          y={FOOT_Y}
          anchor="end"
          size={11.5}
          weight={700}
          tone={isBadOutcome(run) ? "fail" : "probe"}
        >
          {outcomeText(run, copy)}
        </Label>
      ) : null}
    </Diagram>
  );
}
