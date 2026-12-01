import { COPY } from "@/entities/pattern/catalog/eventual-consistency/copy";
import {
  REPLICAS,
  run,
  stateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/eventual-consistency/simulation";
import {
  ackedSteps,
  clientReads,
  newestStarted,
  plotX,
  plotY,
  READ_TONE,
  readKind,
  readSteps,
  versionOf,
  type PlotRow,
} from "@/entities/pattern/catalog/eventual-consistency/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label } from "@/shared/sim/diagram";
import { pathD } from "@/shared/sim/geometry";
import { FAINT, GRID, INK, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card computes both traces once. */
const LANES = THUMBNAIL_SCENARIO.lanes.map((params) => ({
  label: params.readConsistency,
  trace: run(params),
}));
const LANE_H = 56;

/**
 * The card loop: the same run at ONE/ONE (top) and QUORUM/QUORUM (bottom), through the same model
 * and stage helpers as the detail simulation. Each lane shows the three replicas (filled once they
 * hold the newest write) and reader A's and the writer's reads over the acknowledged write: at
 * ONE a read steps back down (red), at QUORUM every read only steps up.
 */
export function EventualConsistencyThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {LANES.map(({ label, trace }, index) => {
            const top = index * LANE_H;
            const now = Math.min(time, trace.endsAt);
            const { state } = stateAt(trace, now);
            const newest = newestStarted(trace, now);
            const tones: Tone[] = REPLICAS.map((name) =>
              state.replicas[name].timestamp === newest && newest > 0 ? "on" : "idle",
            );
            const row: PlotRow = { x: 60, w: 110, base: top + 46, step: 12, spanMs: trace.endsAt };
            const reads = [...clientReads(trace, "A", now), ...clientReads(trace, "writer", now)];
            return (
              <g key={label}>
                <Label x={8} y={top + 13} anchor="start" size={8} weight={600} tone="on" mono>
                  {label}
                </Label>
                <Cells x={8} y={top + 24} w={42} h={16} slots={3} tones={tones} />
                <rect
                  x={row.x}
                  y={top + 8}
                  width={row.w}
                  height={44}
                  fill="none"
                  stroke={GRID}
                  strokeWidth={0.6}
                />
                <path
                  d={pathD(ackedSteps(trace, row, now))}
                  fill="none"
                  stroke={FAINT}
                  strokeWidth={1.2}
                  strokeDasharray="3 2"
                />
                <path
                  d={pathD(readSteps(clientReads(trace, "A", now), row, now))}
                  fill="none"
                  stroke={INK}
                  strokeWidth={1.1}
                />
                {reads
                  .filter((read) => readKind(read) !== "fresh")
                  .map((read) => (
                    <circle
                      key={`${read.client}-${read.at}`}
                      cx={plotX(row, read.at)}
                      cy={plotY(row, versionOf(read.value))}
                      r={2.6}
                      fill={toneColor(READ_TONE[readKind(read)])}
                    />
                  ))}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
