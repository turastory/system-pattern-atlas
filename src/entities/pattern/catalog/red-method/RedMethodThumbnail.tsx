import { COPY } from "@/entities/pattern/catalog/red-method/copy";
import {
  CPU,
  path,
  ROUTE_COLOR,
  THUMB,
  TROUBLE,
} from "@/entities/pattern/catalog/red-method/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded run. */
const PLAY_MS = 3_600;
const PERIOD_MS = PLAY_MS + 2_200;
const STILL_AT_MS = PLAY_MS + 100;

const X0 = 14;
const X1 = 162;
const TOP = 16;
const BASE = 74;
const CPU_BASE = 100;
const N = THUMB.cart.length;
const x = (i: number) => X0 + (i / (N - 1)) * (X1 - X0);
const y = (seconds: number) => BASE - (seconds / 0.4) * (BASE - TOP);
const cpuY = (share: number) => CPU_BASE - (share / 0.5) * 18;

/**
 * The card loop: three routes' p99 lines draw left to right above the flat process CPU line; the
 * cart line jumps to about 350 ms and turns red while the rest stay where they were.
 */
export function RedMethodThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const shown = Math.max(2, Math.ceil(Math.min(1, elapsed / PLAY_MS) * N));
  const pts = (values: readonly number[], f: (v: number) => number) =>
    path(values.slice(0, shown).map((v, i) => [x(i), f(v)]));
  const isJumped = THUMB.cart.slice(0, shown).some((v) => v > 0.2);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <line x1={X0} x2={X1} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={0.8} />
          <line x1={X0} x2={X1} y1={CPU_BASE} y2={CPU_BASE} stroke={WIRE} strokeWidth={0.8} />
          <path
            d={pts(THUMB.items, y)}
            fill="none"
            stroke={ROUTE_COLOR["/api/items"]}
            strokeWidth={1.4}
          />
          <path
            d={pts(THUMB.search, y)}
            fill="none"
            stroke={ROUTE_COLOR["/api/search"]}
            strokeWidth={1.4}
          />
          <path
            d={pts(THUMB.cart, y)}
            fill="none"
            stroke={isJumped ? TROUBLE : ROUTE_COLOR["/api/cart"]}
            strokeWidth={1.8}
          />
          <path d={pts(THUMB.cpu, cpuY)} fill="none" stroke={CPU} strokeWidth={1.4} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
