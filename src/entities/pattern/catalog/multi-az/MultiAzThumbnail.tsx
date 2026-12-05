import { COPY } from "@/entities/pattern/catalog/multi-az/copy";
import { RECORDED } from "@/entities/pattern/catalog/multi-az/recordedRuns";
import {
  A,
  caseOf,
  endpointsAt,
  podsAt,
  THUMBNAIL_SCENARIO,
  zoneOutOfServiceAt,
} from "@/entities/pattern/catalog/multi-az/simulation";
import {
  binRequests,
  podSlot,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/multi-az/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the recorded spread-dns case once. */
const RC = caseOf(RECORDED, THUMBNAIL_SCENARIO.case);
const OUT = zoneOutOfServiceAt(RC) ?? Infinity;
const STRIP: Strip = { x: 12, w: 152, from: THUMBNAIL_SCENARIO.from, to: THUMBNAIL_SCENARIO.to };
const LENGTH = (THUMBNAIL_SCENARIO.to - THUMBNAIL_SCENARIO.from) * THUMBNAIL_SCENARIO.slow;
const BOX_X = [10, 63, 116] as const;
const BOX_W = 50;
const CHART_Y = 100;
const CHART_H = 30;

/**
 * The card loop: the recorded spread-dns case through the same model and stage helpers as the
 * chapter scenes. zone-a drops off, a third of the requests fail, then b and c answer all.
 */
export function MultiAzThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const at = THUMBNAIL_SCENARIO.from + Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  const cut = at >= 0;
  const ready = new Set(endpointsAt(RC, at));
  const slots = [0, 0, 0];
  const bins = binRequests(RC.requests, STRIP, at, 1_000);
  const unit = CHART_H / RC.load;
  const barW = (STRIP.w / (STRIP.to - STRIP.from)) * 1_000 - 1;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {BOX_X.map((x, zone) => (
            <rect
              key={x}
              x={x}
              y={10}
              width={BOX_W}
              height={40}
              rx={5}
              fill="none"
              stroke={zone === A && cut ? toneColor("fail") : toneColor("on")}
              strokeWidth={1.4}
              strokeDasharray={zone === A && cut ? "3 2" : undefined}
            />
          ))}
          {podsAt(RC, at)
            .filter((pod) => pod.zone >= 0)
            .map((pod) => {
              const slot = slots[pod.zone] ?? 0;
              slots[pod.zone] = slot + 1;
              const { x, y } = podSlot({ x: BOX_X[pod.zone] ?? 0, y: 23, w: BOX_W }, slot, 12, 4);
              const tone: Tone = !ready.has(pod.pod)
                ? "idle"
                : pod.zone === A && cut
                  ? "fail"
                  : "on";
              return (
                <rect
                  key={pod.pod}
                  x={x - 6}
                  y={y - 6}
                  width={12}
                  height={12}
                  rx={2}
                  fill={tone === "idle" ? "none" : toneColor(tone)}
                  stroke={tone === "idle" ? GRID : toneColor(tone)}
                />
              );
            })}
          <line
            x1={STRIP.x}
            x2={STRIP.x + STRIP.w}
            y1={CHART_Y}
            y2={CHART_Y}
            stroke={GRID}
            strokeWidth={0.8}
          />
          {bins.map((bin) => {
            const x = stripX(STRIP, bin.from) + 0.5;
            const okH = bin.ok * unit;
            const failH = bin.failed * unit;
            return (
              <g key={bin.from}>
                <rect
                  x={x}
                  y={CHART_Y - okH}
                  width={barW}
                  height={okH}
                  fill={toneColor("on")}
                  opacity={0.55}
                />
                <rect
                  x={x}
                  y={CHART_Y - okH - failH}
                  width={barW}
                  height={failH}
                  fill={toneColor("fail")}
                />
              </g>
            );
          })}
          {at >= OUT ? (
            <rect
              x={stripX(STRIP, OUT) - 1}
              y={CHART_Y - CHART_H - 4}
              width={2}
              height={CHART_H + 8}
              fill={toneColor("block")}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
