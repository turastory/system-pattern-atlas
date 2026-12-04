import { COPY } from "@/entities/pattern/catalog/time-ordered-id/copy";
import {
  run,
  stateAt,
  THUMBNAIL_PARAMS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/time-ordered-id/simulation";
import { pageLefts } from "@/entities/pattern/catalog/time-ordered-id/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS = [
  { name: "v4", trace: run(THUMBNAIL_PARAMS.random), top: 18 },
  { name: "v7", trace: run(THUMBNAIL_PARAMS.time), top: 66 },
] as const;
const PAGE = { w: 19, gap: 4, slot: 6.5 } as const;
const CAPACITY = THUMBNAIL_PARAMS.time.pageCapacity;

/**
 * The card loop: the same twelve inserts go into an index keyed by UUIDv4 (top) and one keyed
 * by UUIDv7 (bottom). The UUIDv7 pages fill left to right and stay full; the UUIDv4 keys land
 * anywhere and leave more, half-empty pages. The newest id is highlighted.
 */
export function TimeOrderedIdThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const count = Math.min(THUMBNAIL_SCENARIO.ids, Math.floor(time / THUMBNAIL_SCENARIO.stepMs) + 1);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map((row) => {
            const state = stateAt(row.trace, count);
            const lefts = pageLefts(state.pages.length, PAGE.w, PAGE.gap, 102);
            const height = CAPACITY * PAGE.slot + 4;
            return (
              <g key={row.name}>
                <Label
                  x={10}
                  y={row.top + height / 2}
                  anchor="start"
                  size={9}
                  weight={700}
                  mono
                  tone="on"
                >
                  {row.name}
                </Label>
                {state.pages.map((page, index) => (
                  <g key={index}>
                    <rect
                      x={lefts[index]}
                      y={row.top}
                      width={PAGE.w}
                      height={height}
                      rx={2.5}
                      fill={ROLE_FILL.store}
                      stroke={INK}
                      strokeWidth={0.9}
                    />
                    {Array.from({ length: CAPACITY }, (_, slot) => {
                      const id = page[slot];
                      const fresh = id?.order === count;
                      return (
                        <rect
                          key={slot}
                          x={lefts[index]! + 3}
                          y={row.top + 2 + slot * PAGE.slot + 0.6}
                          width={PAGE.w - 6}
                          height={PAGE.slot - 1.2}
                          rx={1}
                          fill={id ? (fresh ? STATE.probe.strong : INK) : PAPER}
                          stroke={id ? "none" : WIRE}
                          strokeWidth={0.6}
                        />
                      );
                    })}
                  </g>
                ))}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
