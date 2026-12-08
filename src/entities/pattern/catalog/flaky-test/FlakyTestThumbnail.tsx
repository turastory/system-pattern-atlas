import { COPY } from "@/entities/pattern/catalog/flaky-test/copy";
import { RECORDED } from "@/entities/pattern/catalog/flaky-test/recordedRuns";
import { THUMBNAIL } from "@/entities/pattern/catalog/flaky-test/simulation";
import { litCount, spread } from "@/entities/pattern/catalog/flaky-test/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { FAINT, GRID, PAPER, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const COLS = 50;
const SIZE = 2.2;
const GAP = 0.5;
const X = 20;

function Row({
  failed,
  y,
  share,
}: {
  readonly failed: number;
  readonly y: number;
  readonly share: number;
}) {
  const runs = RECORDED.runs;
  const red = spread(failed, runs);
  const lit = litCount(runs, share);
  return (
    <g>
      {Array.from({ length: runs }, (_, index) => {
        const on = index < lit;
        const bad = red.has(index);
        return (
          <rect
            key={index}
            x={X + (index % COLS) * (SIZE + GAP)}
            y={y + Math.floor(index / COLS) * (SIZE + GAP)}
            width={SIZE}
            height={SIZE}
            fill={!on ? PAPER : bad ? toneColor("fail") : FAINT}
            stroke={on ? "none" : GRID}
            strokeWidth={0.2}
          />
        );
      })}
    </g>
  );
}

/**
 * The card loop: four rows of 200 runs (timing, port, random id, replica) fill in with their
 * recorded failures, then the same four rows after the fixes fill in with none.
 */
export function FlakyTestThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.85));
  const before = Math.min(1, share / 0.45);
  const after = Math.min(1, Math.max(0, (share - 0.5) / 0.45));
  const b = RECORDED.ts.beforeDefault.tests;
  const a = RECORDED.ts.afterShuffle.tests;
  const pick = [
    [b.timing, a.timing],
    [b.portA, a.portA],
    [b.random, a.random],
    [b.retryPlain, a.retryPlain],
  ] as const;
  const blockH = 4 * (SIZE + GAP);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {pick.map(([failed], index) => (
            <Row key={`b${index}`} failed={failed} y={4 + index * (blockH + 1.5)} share={before} />
          ))}
          <line
            x1={X}
            y1={55}
            x2={X + COLS * (SIZE + GAP)}
            y2={55}
            stroke={WIRE}
            strokeDasharray="2 2"
          />
          {pick.map(([, failed], index) => (
            <Row key={`a${index}`} failed={failed} y={58 + index * (blockH + 1.5)} share={after} />
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
