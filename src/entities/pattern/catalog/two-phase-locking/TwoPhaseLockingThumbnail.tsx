import { COPY } from "@/entities/pattern/catalog/two-phase-locking/copy";
import {
  simulate,
  THUMBNAIL,
  type Frame,
  type TxName,
} from "@/entities/pattern/catalog/two-phase-locking/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Node, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { INK, PAPER, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = simulate(THUMBNAIL);
const LAST = RUN.frames.length - 1;
const TICK_MS = 600;
const PERIOD_MS = TICK_MS * LAST + 2_000;
/** Reduced motion: T1 has just committed and T2 has summed both items. */
const STILL_MS = TICK_MS * LAST;
const LANE_Y: Record<TxName, number> = { T1: 14, T2: 34 };
const stepX = (tick: number) => 30 + (tick - 0.5) * 15.5;

/**
 * The card loop: Strict 2PL. T1 locks x and y while it moves 10 between them; T2's read waits
 * (amber) until T1's COMMIT releases every lock, then sums 100.
 */
export function TwoPhaseLockingThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(PERIOD_MS, STILL_MS);
  const cursor = Math.min(LAST, Math.floor(time / TICK_MS));
  const frame = RUN.frames[cursor] as Frame;
  const reads = frame.tx.T2.reads;
  const sum = reads.x !== undefined && reads.y !== undefined ? reads.x + reads.y : "-";

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(["T1", "T2"] as const).map((tx) => (
            <TxLane
              key={tx}
              x={4}
              y={LANE_Y[tx]}
              w={168}
              label={tx}
              chipWidth={18}
              fontSize={7.5}
            />
          ))}
          {RUN.frames
            .slice(1, cursor + 1)
            .map((step) =>
              (["T1", "T2"] as const).map((tx) =>
                step.actor === tx ? (
                  <circle
                    key={`${step.tick}-${tx}`}
                    cx={stepX(step.tick)}
                    cy={LANE_Y[tx]}
                    r={3.6}
                    fill={INK}
                    stroke={INK}
                  />
                ) : step.tx[tx].waiting ? (
                  <circle
                    key={`${step.tick}-${tx}`}
                    cx={stepX(step.tick)}
                    cy={LANE_Y[tx]}
                    r={3.6}
                    fill={STATE.block.strong}
                  />
                ) : null,
              ),
            )}
          {(["x", "y"] as const).map((item, index) => {
            const locked = frame.tx.T1.locks.some((lock) => lock.item === item);
            const waited = frame.tx.T2.waiting?.item === item;
            return (
              <Node
                key={item}
                x={30 + index * 52}
                y={78}
                w={44}
                h={30}
                radius={5}
                role="store"
                tone={waited ? "block" : undefined}
              >
                <Label x={30 + index * 52} y={83} size={10} weight={650} tone="on" mono>
                  {`${item}=${frame.values[item]}`}
                </Label>
                {locked ? (
                  <rect
                    x={30 + index * 52 - 5}
                    y={66}
                    width={10}
                    height={7}
                    rx={1.5}
                    fill={PAPER}
                    stroke={INK}
                    strokeWidth={1}
                  />
                ) : (
                  <rect
                    x={30 + index * 52 - 5}
                    y={66}
                    width={10}
                    height={7}
                    rx={1.5}
                    fill="none"
                    stroke={WIRE}
                    strokeWidth={0.8}
                    strokeDasharray="2 1.5"
                  />
                )}
              </Node>
            );
          })}
          <ValueLabel
            x={148}
            y={84}
            size={18}
            captionSize={7.5}
            caption={copy.thumb.sum}
            value={sum}
            tone={sum === "-" ? "idle" : "on"}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
