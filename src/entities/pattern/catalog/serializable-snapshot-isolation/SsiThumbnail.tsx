import { shownView, stepTone } from "@/entities/pattern/catalog/isolation-levels/stage";
import { COPY } from "@/entities/pattern/catalog/serializable-snapshot-isolation/copy";
import {
  onCallAt,
  rowsAt,
  runFor,
  THUMBNAIL,
  thumbnailCursor,
} from "@/entities/pattern/catalog/serializable-snapshot-isolation/simulation";
import { liveOutcome } from "@/entities/pattern/catalog/serializable-snapshot-isolation/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { INK, PAPER, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = runFor(THUMBNAIL.params);
const LANE_Y: Readonly<Record<string, number>> = { T1: 20, T2: 47 };
const laneY = (session: string) => LANE_Y[session] ?? 0;
const stepX = (n: number) => 36 + (n - 1) * 18.6;
const BOX = { x: 8, y: 74, w: 44, h: 20, gap: 6 } as const;

/**
 * The card loop: PostgreSQL 17 SERIALIZABLE. Both read two on call, both take one doctor off,
 * T1 commits, and T2's COMMIT fails with 40001, so one doctor stays on call.
 */
export function SsiThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const cursor = thumbnailCursor(time);
  const rows = rowsAt(RUN, cursor);
  const outcome = liveOutcome(RUN, cursor);
  const onCall = onCallAt(RUN, cursor);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(["T1", "T2"] as const).map((session) => (
            <TxLane
              key={session}
              x={4}
              y={laneY(session)}
              w={168}
              label={session}
              chipWidth={19}
              fontSize={7.5}
            />
          ))}
          {RUN.steps.map((step, index) => (
            <StepBadge
              key={index}
              x={stepX(index + 1)}
              y={laneY(step.session)}
              n={index + 1}
              r={index + 1 === cursor ? 7.5 : 6}
              tone={stepTone(shownView(RUN, index, cursor))}
            />
          ))}
          {outcome.kind === "error" ? (
            <Label x={172} y={33.5} anchor="end" size={7.5} tone="block" weight={700} mono>
              {outcome.code}
            </Label>
          ) : null}
          {rows.map((row, index) => {
            const x = BOX.x + index * (BOX.w + BOX.gap);
            const pending = row.pending !== null;
            return (
              <g key={row.id}>
                <rect
                  x={x}
                  y={BOX.y}
                  width={BOX.w}
                  height={BOX.h}
                  rx={3}
                  fill={PAPER}
                  stroke={pending ? INK : WIRE}
                  strokeDasharray={pending ? "3 2" : undefined}
                />
                <text
                  x={x + BOX.w / 2}
                  y={BOX.y + BOX.h / 2}
                  fontSize={7.5}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={INK}
                  className="font-mono"
                >
                  {`${row.id} ${row.pending?.value ?? row.committed}`}
                </text>
              </g>
            );
          })}
          <ValueLabel
            x={142}
            y={90}
            size={20}
            captionSize={8}
            caption={copy.onCall}
            value={onCall}
            tone={onCall === 0 ? "fail" : "on"}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
