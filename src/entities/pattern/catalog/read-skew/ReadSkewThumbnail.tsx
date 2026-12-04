import { shownView, stepTone } from "@/entities/pattern/catalog/isolation-levels/stage";
import { COPY } from "@/entities/pattern/catalog/read-skew/copy";
import {
  accountsAt,
  readerAt,
  runFor,
  THUMBNAIL,
  thumbnailCursor,
} from "@/entities/pattern/catalog/read-skew/simulation";
import { liveOutcome, outcomeTone } from "@/entities/pattern/catalog/read-skew/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { INK, PAPER, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = runFor(THUMBNAIL.params);
const LANE_Y: Readonly<Record<string, number>> = { T1: 20, T2: 47 };
const laneY = (session: string) => LANE_Y[session] ?? 0;
const stepX = (n: number) => 36 + (n - 1) * 18.6;
const BOX = { x: 8, y: 72, w: 46, h: 22, gap: 6 } as const;

/**
 * The card loop: PostgreSQL 17 READ COMMITTED. T1 reads x = 50, T2 moves 10 from x to y and
 * commits, T1 reads y = 60, and the sum T1 saw turns red at 110.
 */
export function ReadSkewThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const cursor = thumbnailCursor(time);
  const accounts = accountsAt(RUN, cursor);
  const reader = readerAt(RUN, cursor);
  const outcome = liveOutcome(RUN, cursor);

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
          {accounts.map((account, index) => {
            const x = BOX.x + index * (BOX.w + BOX.gap);
            const pending = account.pending !== null;
            return (
              <g key={account.id}>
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
                  x={x + 6}
                  y={BOX.y + BOX.h / 2}
                  fontSize={8}
                  dominantBaseline="middle"
                  fill={INK}
                  className="font-mono"
                >
                  {account.id}
                </text>
                <text
                  x={x + BOX.w - 6}
                  y={BOX.y + BOX.h / 2}
                  fontSize={9}
                  fontWeight={700}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fill={INK}
                  className="font-mono"
                >
                  {account.pending ?? account.committed}
                </text>
              </g>
            );
          })}
          <ValueLabel
            x={142}
            y={88}
            size={20}
            captionSize={8}
            caption={copy.sum}
            value={reader.sum ?? "-"}
            tone={reader.sum === null ? "idle" : outcomeTone(outcome)}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
