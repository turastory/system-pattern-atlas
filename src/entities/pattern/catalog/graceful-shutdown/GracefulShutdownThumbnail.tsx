import { COPY } from "@/entities/pattern/catalog/graceful-shutdown/copy";
import { OTHERS, THUMB, VICTIM } from "@/entities/pattern/catalog/graceful-shutdown/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 4_800;
const PERIOD_MS = PLAY_MS + 1_600;
const STILL_AT_MS = PLAY_MS + 100;

const ROUTER = { x: 10, y: 34, w: 26, h: 22 };
const POD = { x: 92, w: 40, h: 16, gap: 6, y0: 18 };
const BAR_Y = 100;
const BAR_X0 = 12;
const BAR_X1 = 164;

/**
 * The card loop of gs/prestop: three Pods take requests; the top one is deleted and its line from
 * the Service goes; it keeps answering the requests it has, its count falls to 0, and only then
 * does it stop. The strip below is that count over time, and the run ends with 0 failed.
 */
export function GracefulShutdownThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const buckets = THUMB.inFlight.length;
  const endMs = buckets * THUMB.bucketMs;
  const now = Math.min(1, elapsed / PLAY_MS) * endMs;
  const index = Math.min(buckets - 1, Math.floor(now / THUMB.bucketMs));
  const deleted = now >= THUMB.deleteMs;
  const stopped = now >= THUMB.deleteMs + THUMB.stoppedMs;
  const inFlight = THUMB.inFlight[index] ?? 0;
  const max = Math.max(1, ...THUMB.inFlight);
  const step = (BAR_X1 - BAR_X0) / buckets;
  const from = { x: ROUTER.x + ROUTER.w, y: ROUTER.y + ROUTER.h / 2 };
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
          {[0, 1, 2].map((i) => {
            const y = POD.y0 + i * (POD.h + POD.gap);
            const victim = i === 0;
            if (victim && stopped) return null;
            const routed = !victim || !deleted;
            return (
              <g key={i}>
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={POD.x}
                  y2={y + POD.h / 2}
                  stroke={routed ? INK : GRID}
                  strokeWidth={routed ? 0.9 : 0.6}
                  strokeDasharray={routed ? undefined : "2 2"}
                />
                <rect
                  x={POD.x}
                  y={y}
                  width={POD.w}
                  height={POD.h}
                  rx={2}
                  fill={ROLE_FILL.service}
                  stroke={victim ? VICTIM : OTHERS}
                  strokeWidth={0.9}
                  strokeDasharray={victim && deleted ? "2 1.5" : undefined}
                />
                {victim ? (
                  <Label x={POD.x + POD.w + 4} y={y + 11} anchor="start" size={8} mono tone="probe">
                    {String(inFlight)}
                  </Label>
                ) : null}
              </g>
            );
          })}
          <line x1={BAR_X0} x2={BAR_X1} y1={BAR_Y} y2={BAR_Y} stroke={WIRE} strokeWidth={0.8} />
          {Array.from({ length: index + 1 }, (_, i) => {
            const h = ((THUMB.inFlight[i] ?? 0) / max) * 22;
            return h > 0 ? (
              <rect
                key={i}
                x={BAR_X0 + i * step}
                y={BAR_Y - h}
                width={Math.max(1, step - 0.8)}
                height={h}
                fill={VICTIM}
              />
            ) : null;
          })}
          {stopped ? (
            <Label
              x={BAR_X0}
              y={BAR_Y - 28}
              anchor="start"
              size={8.5}
              mono
              weight={700}
              tone="probe"
            >
              {copy.thumb.failed}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
