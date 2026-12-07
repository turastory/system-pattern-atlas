import { COPY } from "@/entities/pattern/catalog/resource-requests-limits/copy";
import {
  latencyY,
  OK,
  SLOW,
  THUMB,
  timeX,
} from "@/entities/pattern/catalog/resource-requests-limits/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 4_800;
const PERIOD_MS = PLAY_MS + 1_600;
const STILL_AT_MS = 4_900;

const X0 = 12;
const X1 = 164;
const PLOT_H = 30;

function Row({
  base,
  label,
  run,
  now,
}: {
  base: number;
  label: string;
  run: { readonly sent: readonly number[]; readonly latency: readonly number[] };
  now: number;
}) {
  return (
    <g>
      <Label x={X0} y={base - PLOT_H - 4} anchor="start" size={8} mono tone="on">
        {label}
      </Label>
      <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
      <line
        x1={X0}
        x2={X1}
        y1={base - latencyY(100.01, PLOT_H)}
        y2={base - latencyY(100.01, PLOT_H)}
        stroke={WIRE}
        strokeWidth={0.4}
        strokeDasharray="1 2"
      />
      {run.sent.map((at, i) =>
        at <= now ? (
          <circle
            key={i}
            cx={timeX(THUMB.endMs, at, X0, X1)}
            cy={base - latencyY(run.latency[i] ?? 0, PLOT_H)}
            r={1.3}
            fill={(run.latency[i] ?? 0) >= 100 ? SLOW : OK}
          />
        ) : null,
      )}
    </g>
  );
}

/**
 * The card loop of the two throttle runs: the same requests' latencies as dots, without a CPU
 * limit and with 500m. Under the limit, dots climb past the 100 ms line.
 */
export function ResourceRequestsLimitsThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const now = Math.min(1, elapsed / PLAY_MS) * THUMB.endMs;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Row base={50} label={copy.thumb.nolimit} run={THUMB.nolimit} now={now} />
          <Row base={102} label={copy.thumb.limit} run={THUMB.limit} now={now} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
