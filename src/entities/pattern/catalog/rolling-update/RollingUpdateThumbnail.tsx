import { COPY } from "@/entities/pattern/catalog/rolling-update/copy";
import { THUMB_READY, V1, V2 } from "@/entities/pattern/catalog/rolling-update/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 4_400;
const PERIOD_MS = PLAY_MS + 1_600;
const STILL_AT_MS = PLAY_MS + 100;

const ROUTER = { x: 10, y: 40, w: 26, h: 22 };
const SLOT_X = 64;
const SLOT_W = 18;
const SLOT_GAP = 4;
const SLOT_Y = 42;
const SLOT_H = 18;
const BAR_Y = 104;
const BAR_X0 = 12;
const BAR_X1 = 164;

/**
 * The card loop of ru/s1u0: four grey v1 Pods take traffic; a blue v2 Pod starts beside them,
 * turns ready, and a v1 Pod leaves, until four v2 Pods remain. The strip below counts ready Pods
 * and never drops below four.
 */
export function RollingUpdateThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const buckets = THUMB_READY.v1.length;
  const index = Math.min(buckets - 1, Math.floor((elapsed / PLAY_MS) * buckets));
  const readyV1 = THUMB_READY.v1[index]!;
  const readyV2 = THUMB_READY.v2[index]!;
  // A v2 Pod that exists but is not ready yet: the surge Pod while the rollout runs.
  const starting = index * THUMB_READY.bucketMs >= THUMB_READY.rolloutMs && readyV1 > 0 ? 1 : 0;
  const slots = [
    ...Array.from({ length: readyV2 }, () => ({ color: V2, ready: true })),
    ...Array.from({ length: starting }, () => ({ color: V2, ready: false })),
    ...Array.from({ length: readyV1 }, () => ({ color: V1, ready: true })),
  ];
  const from = { x: ROUTER.x + ROUTER.w, y: ROUTER.y + ROUTER.h / 2 };
  const step = (BAR_X1 - BAR_X0) / buckets;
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
          {slots.map((slot, i) => {
            const x = SLOT_X + i * (SLOT_W + SLOT_GAP);
            return (
              <g key={i}>
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={x + SLOT_W / 2}
                  y2={SLOT_Y}
                  stroke={slot.ready ? slot.color : GRID}
                  strokeWidth={slot.ready ? 1 : 0.6}
                  strokeDasharray={slot.ready ? undefined : "2 2"}
                />
                <rect
                  x={x}
                  y={SLOT_Y}
                  width={SLOT_W}
                  height={SLOT_H}
                  rx={2}
                  fill={slot.ready ? slot.color : ROLE_FILL.service}
                  stroke={slot.color}
                  strokeWidth={0.8}
                  strokeDasharray={slot.ready ? undefined : "2 1.5"}
                />
              </g>
            );
          })}
          <line x1={BAR_X0} x2={BAR_X1} y1={BAR_Y} y2={BAR_Y} stroke={WIRE} strokeWidth={0.8} />
          {Array.from({ length: index + 1 }, (_, i) =>
            Array.from({ length: THUMB_READY.v1[i]! + THUMB_READY.v2[i]! }, (_, c) => (
              <rect
                key={`${i}-${c}`}
                x={BAR_X0 + i * step}
                y={BAR_Y - (c + 1) * 3}
                width={Math.max(1, step - 1)}
                height={2.4}
                fill={c < THUMB_READY.v1[i]! ? V1 : V2}
              />
            )),
          )}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
