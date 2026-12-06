import { COPY } from "@/entities/pattern/catalog/canary-release/copy";
import { CANARY, FAILED, THUMB_RUN, timeX } from "@/entities/pattern/catalog/canary-release/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID, INK, MUTED, ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 4_000;
const PERIOD_MS = PLAY_MS + 1_800;
const STILL_AT_MS = PLAY_MS + 100;
const END_MS = THUMB_RUN.perSecond.length * 1000;

const ROUTER = { x: 12, y: 30, w: 28, h: 24 };
const STABLE_BOX = { x: 110, y: 10, w: 54, h: 34 };
const CANARY_BOX = { x: 110, y: 58, w: 30, h: 18 };
const BAR_Y = 104;

/**
 * The card loop: most requests stream to stable, a thin one to the canary. Red failures show up
 * on the canary, and at the recorded check the stream to it stops.
 */
export function CanaryReleaseThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const runMs = Math.min(1, elapsed / PLAY_MS) * END_MS;
  const isRolledBack = runMs >= THUMB_RUN.rollbackMs;
  const from = { x: ROUTER.x + ROUTER.w, y: ROUTER.y + ROUTER.h / 2 };
  const toStable = { x: STABLE_BOX.x, y: STABLE_BOX.y + STABLE_BOX.h / 2 };
  const toCanary = { x: CANARY_BOX.x, y: CANARY_BOX.y + CANARY_BOX.h / 2 };
  const phase = (offset: number, speed: number) => (((elapsed / speed + offset) % 1) + 1) % 1;
  const errorsSoFar = THUMB_RUN.errorsPerSecond.reduce<number>(
    (sum, n, i) => sum + (i * 1000 <= runMs ? n : 0),
    0,
  );
  const step = (152 * 1000) / END_MS;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <rect
            x={ROUTER.x}
            y={ROUTER.y}
            width={ROUTER.w}
            height={ROUTER.h}
            rx={3}
            fill={ROLE_FILL.gate}
            stroke={INK}
            strokeWidth={0.8}
          />
          <line
            x1={from.x}
            y1={from.y}
            x2={toStable.x}
            y2={toStable.y}
            stroke={MUTED}
            strokeWidth={1.4}
          />
          <line
            x1={from.x}
            y1={from.y}
            x2={toCanary.x}
            y2={toCanary.y}
            stroke={isRolledBack ? GRID : CANARY}
            strokeWidth={isRolledBack ? 0.8 : 1}
            strokeDasharray={isRolledBack ? "2 2" : undefined}
          />
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const t = phase(i / 6, 700);
            return (
              <circle
                key={i}
                cx={from.x + (toStable.x - from.x) * t}
                cy={from.y + (toStable.y - from.y) * t}
                r={1.8}
                fill={MUTED}
              />
            );
          })}
          {isRolledBack
            ? null
            : [0].map((i) => {
                const t = phase(i, 900);
                return (
                  <circle
                    key={i}
                    cx={from.x + (toCanary.x - from.x) * t}
                    cy={from.y + (toCanary.y - from.y) * t}
                    r={1.8}
                    fill={CANARY}
                  />
                );
              })}
          <rect
            x={STABLE_BOX.x}
            y={STABLE_BOX.y}
            width={STABLE_BOX.w}
            height={STABLE_BOX.h}
            rx={3}
            fill={ROLE_FILL.service}
            stroke={INK}
            strokeWidth={0.8}
          />
          <rect
            x={CANARY_BOX.x}
            y={CANARY_BOX.y}
            width={CANARY_BOX.w}
            height={CANARY_BOX.h}
            rx={3}
            fill={ROLE_FILL.service}
            stroke={isRolledBack ? GRID : CANARY}
            strokeWidth={isRolledBack ? 0.8 : 1.4}
          />
          {Array.from({ length: errorsSoFar }, (_, i) => (
            <rect
              key={i}
              x={CANARY_BOX.x + CANARY_BOX.w + 4 + i * 5}
              y={CANARY_BOX.y + 6}
              width={3}
              height={6}
              fill={FAILED}
            />
          ))}
          <line x1={12} x2={164} y1={BAR_Y} y2={BAR_Y} stroke={WIRE} strokeWidth={0.8} />
          {THUMB_RUN.perSecond.map((n, i) => {
            if (i * 1000 > runMs) return null;
            const h = (n / 22) * 14;
            return (
              <rect
                key={i}
                x={timeX(END_MS, i * 1000, 12, 164)}
                y={BAR_Y - h}
                width={step - 2}
                height={h}
                fill={CANARY}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
