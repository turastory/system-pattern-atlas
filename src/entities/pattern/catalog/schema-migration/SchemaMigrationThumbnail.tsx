import { COPY } from "@/entities/pattern/catalog/schema-migration/copy";
import {
  APPLIED,
  FAILED,
  THUMB_ATTEMPTS,
  THUMB_LONG_TX,
  timeX,
  WAITING,
} from "@/entities/pattern/catalog/schema-migration/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, MUTED, PAPER, ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 4_400;
const PERIOD_MS = PLAY_MS + 1_800;
const STILL_AT_MS = PLAY_MS + 100;
/** V1 and V2 land in the first part; the rest replays sm/lock-timeout for V3. */
const FILES_MS = 1_200;
const RUN_END = 4_000;

const FILE_X = 10;
const LEDGER_X = 104;
const ROW_Y = [12, 31, 50] as const;
const ROW_H = 16;

/**
 * The card loop: numbered files drop into the ledger in order. V3's ALTER waits behind a long
 * transaction, gives up at each timeout, and goes through once the transaction ends.
 */
export function SchemaMigrationThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const runMs = Math.max(0, ((elapsed - FILES_MS) / (PLAY_MS - FILES_MS)) * RUN_END);
  const last = THUMB_ATTEMPTS[THUMB_ATTEMPTS.length - 1]!;
  const isV3Applied = runMs >= last.endMs;
  const landed = [elapsed >= FILES_MS / 2, elapsed >= FILES_MS, isV3Applied];
  const x = (ms: number) => timeX(RUN_END, ms, 12, 164);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROW_Y.map((y, index) => {
            const isLanded = landed[index];
            return (
              <g key={y}>
                <rect
                  x={FILE_X}
                  y={y}
                  width={34}
                  height={ROW_H}
                  rx={2}
                  fill={PAPER}
                  stroke={isLanded ? GRID : INK}
                  strokeWidth={0.8}
                />
                <Label
                  x={FILE_X + 17}
                  y={y + ROW_H / 2}
                  size={8}
                  mono
                  tone={isLanded ? "idle" : "on"}
                >
                  {`V${index + 1}`}
                </Label>
                <line
                  x1={FILE_X + 38}
                  x2={LEDGER_X - 4}
                  y1={y + ROW_H / 2}
                  y2={y + ROW_H / 2}
                  stroke={isLanded ? APPLIED : GRID}
                  strokeWidth={isLanded ? 1 : 0.6}
                  strokeDasharray={isLanded ? undefined : "2 2"}
                />
                <rect
                  x={LEDGER_X}
                  y={y}
                  width={62}
                  height={ROW_H}
                  rx={2}
                  fill={isLanded ? ROLE_FILL.store : PAPER}
                  stroke={isLanded ? APPLIED : WIRE}
                  strokeWidth={0.8}
                />
                {isLanded ? (
                  <Label x={LEDGER_X + 31} y={y + ROW_H / 2} size={8} mono tone="probe">
                    {String(index + 1)}
                  </Label>
                ) : null}
              </g>
            );
          })}
          {runMs >= THUMB_LONG_TX.beginMs ? (
            <rect
              x={x(THUMB_LONG_TX.beginMs)}
              y={76}
              width={x(Math.min(runMs, THUMB_LONG_TX.commitMs)) - x(THUMB_LONG_TX.beginMs)}
              height={5}
              rx={1.5}
              fill={MUTED}
            />
          ) : null}
          {THUMB_ATTEMPTS.map((attempt) => {
            if (runMs < attempt.startMs) return null;
            const end = Math.min(runMs, attempt.endMs);
            return (
              <g key={attempt.startMs}>
                <rect
                  x={x(attempt.startMs)}
                  y={88}
                  width={Math.max(attempt.isOk ? 3 : 1, x(end) - x(attempt.startMs))}
                  height={7}
                  rx={1}
                  fill={attempt.isOk ? APPLIED : WAITING}
                />
                {!attempt.isOk && runMs >= attempt.endMs ? (
                  <line
                    x1={x(attempt.endMs) + 1}
                    x2={x(attempt.endMs) + 1}
                    y1={86}
                    y2={97}
                    stroke={FAILED}
                    strokeWidth={1.2}
                  />
                ) : null}
              </g>
            );
          })}
          <line x1={12} x2={164} y1={102} y2={102} stroke={WIRE} strokeWidth={0.6} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
