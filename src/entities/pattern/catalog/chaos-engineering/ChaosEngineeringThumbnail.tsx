import { COPY } from "@/entities/pattern/catalog/chaos-engineering/copy";
import {
  RECORDED,
  RUNS,
  type RecordedRun,
} from "@/entities/pattern/catalog/chaos-engineering/recordedRuns";
import { THUMBNAIL } from "@/entities/pattern/catalog/chaos-engineering/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const CELLS = 14;
const CELL_X = 46;
const CELL_STEP = 8.5;

/**
 * The card loop: the control row fills with ink requests that succeed; the experiment row, whose
 * dependency calls get the injected latency, fills with red ones (the latencyBug5 run).
 */
export function ChaosEngineeringThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const shown = Math.floor(share * CELLS);
  const run: RecordedRun = RUNS.latencyBug5;
  const rows = [
    { y: 34, failed: run.control.ok === 0 },
    { y: 76, failed: run.experiment.ok === 0 },
  ];
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {rows.map((row, index) => (
            <g key={row.y}>
              <circle
                cx={24}
                cy={row.y}
                r={10}
                fill={ROLE_FILL.client}
                stroke={index === 1 && shown > 0 ? toneColor("fail") : INK}
              />
              <rect
                x={CELL_X - 3}
                y={row.y - 9}
                width={CELLS * CELL_STEP + 4}
                height={18}
                rx={2}
                fill="none"
                stroke={GRID}
              />
              {Array.from({ length: shown }, (_, i) => (
                <rect
                  key={i}
                  x={CELL_X + i * CELL_STEP}
                  y={row.y - 6}
                  width={6}
                  height={12}
                  rx={1}
                  fill={toneColor(row.failed ? "fail" : "on")}
                  fillOpacity={row.failed ? 0.85 : 0.55}
                />
              ))}
            </g>
          ))}
          {shown > 0 ? (
            <Label x={24} y={98} size={9} mono weight={700} tone="fail">
              {`+${RECORDED.config.delayMs / 1000}s`}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
