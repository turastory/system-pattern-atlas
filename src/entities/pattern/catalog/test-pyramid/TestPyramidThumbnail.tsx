import { COPY } from "@/entities/pattern/catalog/test-pyramid/copy";
import { RECORDED, type Suite } from "@/entities/pattern/catalog/test-pyramid/recordedRuns";
import { THUMBNAIL } from "@/entities/pattern/catalog/test-pyramid/simulation";
import { gridCells, rowTop, type GridLayout } from "@/entities/pattern/catalog/test-pyramid/stage";
import { TestCell } from "@/entities/pattern/catalog/test-pyramid/TestCell";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const LAYOUT: Omit<GridLayout, "cx"> = { top: 22, cell: 5, cellH: 11, gap: 1.2, rowGap: 9 };
const GRIDS: readonly { readonly suite: Suite; readonly cx: number; readonly x: number }[] = [
  { suite: "cone", cx: 46, x: 2 },
  { suite: "pyramid", cx: 132, x: 92 },
];

/**
 * The card loop: the cone suite beside the pyramid suite, one cell per test. The cap bug's row
 * (unit, pricing) is outlined in both; then the tests that failed for it turn red.
 */
export function TestPyramidThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const marked = share >= 0.25;
  const lit = share >= 0.55;
  const bugRow = rowTop("Unit", { ...LAYOUT, cx: 0 });
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <line x1={89} y1={14} x2={89} y2={98} stroke={WIRE} strokeDasharray="2 2" />
          {GRIDS.map(({ suite, cx, x }) => {
            const failed = new Set<string>(RECORDED.failed[THUMBNAIL.bug][suite]);
            return (
              <g key={suite}>
                {marked ? (
                  <rect
                    x={x}
                    y={bugRow - 3}
                    width={84}
                    height={(LAYOUT.cellH ?? LAYOUT.cell) + 6}
                    rx={3}
                    fill="none"
                    stroke={toneColor("block")}
                    strokeWidth={1}
                    strokeDasharray="3 2"
                  />
                ) : null}
                {gridCells(suite, { ...LAYOUT, cx }).map((cell) => (
                  <TestCell
                    key={cell.test.name}
                    x={cell.x}
                    y={cell.y}
                    w={LAYOUT.cell}
                    h={LAYOUT.cellH ?? LAYOUT.cell}
                    tone={lit && failed.has(cell.test.name) ? "fail" : undefined}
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
