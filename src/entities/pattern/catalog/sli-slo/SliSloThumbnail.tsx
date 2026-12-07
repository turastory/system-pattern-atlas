import { COPY } from "@/entities/pattern/catalog/sli-slo/copy";
import { axisX, GUIDE, MET, MISSED_COLOR, THUMB } from "@/entities/pattern/catalog/sli-slo/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded run. */
const PLAY_MS = 4_200;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const P0 = 44;
const P1 = 170;
const TOP = 12;
const H = 78;
const N = THUMB.nginx.length;

/**
 * The card loop: the availability SLI so far, as nginx and as the service counted it, draws over
 * the recorded run; at the outage nginx's line drops under the dashed 99% target and turns red.
 */
export function SliSloThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const shown = Math.floor(Math.min(1, elapsed / PLAY_MS) * N);
  const x = (k: number) => axisX(k, -1, N - 1, P0, P1);
  const y = (v: number) => TOP + H - ((v - THUMB.floor) / (1 - THUMB.floor)) * H;
  const rows = [
    { key: "nginx", label: copy.thumbLb, values: THUMB.nginx },
    { key: "app", label: copy.thumbApp, values: THUMB.app },
  ] as const;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <line
            x1={P0}
            x2={P1}
            y1={y(THUMB.objective)}
            y2={y(THUMB.objective)}
            stroke={GUIDE}
            strokeWidth={0.8}
            strokeDasharray="2 2"
          />
          <Label x={4} y={y(THUMB.objective) + 3} anchor="start" size={8} mono>
            99%
          </Label>
          <Label x={4} y={y(1) + 3} anchor="start" size={8} mono>
            100%
          </Label>
          {rows.map((row) => {
            const values = [1, ...row.values];
            const last = values[shown] ?? 1;
            return (
              <g key={row.key}>
                {values.slice(1, shown + 1).map((v, k) => (
                  <line
                    key={k}
                    x1={x(k - 1)}
                    x2={x(k)}
                    y1={y(values[k]!)}
                    y2={y(v)}
                    stroke={v < THUMB.objective ? MISSED_COLOR : MET}
                    strokeWidth={row.key === "nginx" ? 1.6 : 1.2}
                    strokeDasharray={row.key === "app" ? "3 1.5" : undefined}
                  />
                ))}
                <line
                  x1={row.key === "nginx" ? P0 : P0 + 58}
                  x2={row.key === "nginx" ? P0 + 10 : P0 + 68}
                  y1={TOP + H + 9}
                  y2={TOP + H + 9}
                  stroke={last < THUMB.objective ? MISSED_COLOR : MET}
                  strokeWidth={1.4}
                  strokeDasharray={row.key === "app" ? "3 1.5" : undefined}
                />
                <Label
                  x={row.key === "nginx" ? P0 + 13 : P0 + 71}
                  y={TOP + H + 12}
                  anchor="start"
                  size={8}
                  mono
                  weight={700}
                  tone={last < THUMB.objective ? "fail" : "probe"}
                >
                  {row.label}
                </Label>
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
