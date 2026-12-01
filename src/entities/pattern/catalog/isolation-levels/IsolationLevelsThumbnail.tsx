import { COPY } from "@/entities/pattern/catalog/isolation-levels/copy";
import {
  runFor,
  THUMBNAIL,
  thumbnailAt,
  type Database,
} from "@/entities/pattern/catalog/isolation-levels/simulation";
import {
  cellOf,
  liveOutcome,
  shownView,
  stepTone,
  type Session,
} from "@/entities/pattern/catalog/isolation-levels/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, StepBadge, TxLane } from "@/shared/sim/diagram";
import { INK, MUTED, PAPER, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUNS: Record<Database, ReturnType<typeof runFor>> = {
  postgresql: runFor({
    db: "postgresql",
    anomaly: THUMBNAIL.anomaly,
    transactionIsolation: THUMBNAIL.transactionIsolation,
  }),
  mysql: runFor({
    db: "mysql",
    anomaly: THUMBNAIL.anomaly,
    transactionIsolation: THUMBNAIL.transactionIsolation,
  }),
};
const LANE_Y: Record<Session, number> = { T1: 18, T2: 44 };
const stepX = (n: number) => 35 + (n - 1) * 19;
const CELL: Record<Database, { x: number; tag: string }> = {
  postgresql: { x: 8, tag: "PG" },
  mysql: { x: 92, tag: "MySQL" },
};

/**
 * The card loop: the same REPEATABLE READ lost update replayed on PostgreSQL, then on MySQL,
 * through the same stage helpers as the detail simulation. Each engine's cell fills in when its
 * pass ends: PostgreSQL rolls T2 back with 40001, InnoDB commits both and x stays 11.
 */
export function IsolationLevelsThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const { db, cursor } = thumbnailAt(time);
  const run = RUNS[db];
  const waiting = liveOutcome(run, cursor).kind === "waiting";

  /** A cell shows its result once its pass has run every step. */
  const finished = (engine: Database) =>
    (engine === "postgresql" && db === "mysql") || (engine === db && cursor >= THUMBNAIL.stepCount);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(["T1", "T2"] as const).map((session) => (
            <TxLane
              key={session}
              x={4}
              y={LANE_Y[session]}
              w={168}
              label={session}
              chipWidth={19}
              fontSize={7.5}
            />
          ))}
          {run.steps.map((step, index) => (
            <StepBadge
              key={index}
              x={stepX(index + 1)}
              y={LANE_Y[step.session as Session]}
              n={index + 1}
              r={index + 1 === cursor ? 7.5 : 6}
              tone={stepTone(shownView(run, index, cursor))}
            />
          ))}
          {(["postgresql", "mysql"] as const).map((engine) => {
            const cell = cellOf(RUNS[engine]);
            const shown = finished(engine);
            const lost = cell.outcome === "anomaly";
            const state = shown ? STATE[lost ? "fail" : "block"] : null;
            const active = engine === db;
            return (
              <g key={engine}>
                <rect
                  x={CELL[engine].x}
                  y={64}
                  width={76}
                  height={40}
                  rx={5}
                  fill={state ? state.soft : PAPER}
                  stroke={state ? state.strong : active ? INK : WIRE}
                  strokeWidth={active ? 1.6 : 1}
                />
                <text
                  x={CELL[engine].x + 6}
                  y={73}
                  fontSize={7}
                  dominantBaseline="middle"
                  fill={MUTED}
                  className="font-mono"
                >
                  {CELL[engine].tag}
                </text>
                {shown && state ? (
                  <text
                    x={CELL[engine].x + 38}
                    y={89}
                    fontSize={lost ? 15 : 16}
                    fontWeight={700}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={state.ink}
                    className="font-mono"
                  >
                    {lost ? RUNS[engine].final.state : cell.code}
                  </text>
                ) : active && waiting ? (
                  <text
                    x={CELL[engine].x + 38}
                    y={89}
                    fontSize={10}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={STATE.block.ink}
                  >
                    {copy.notes.wait}
                  </text>
                ) : null}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
