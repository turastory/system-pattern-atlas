import { COPY } from "@/entities/pattern/catalog/mvcc/copy";
import {
  cleanupHeld,
  snapshotSpan,
  stateAt,
  THUMB,
  THUMB_PERIOD_MS,
  thumbCursor,
} from "@/entities/pattern/catalog/mvcc/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Node, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { FAINT, GRID, INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = THUMB.run;
const PER_PAGE = RUN.params.tuplesPerPage;
const stepX = (at: number) => 30 + (at - 0.5) * 23.4;
const LANE_Y = 16;
const STRIP_Y = 101;
const PAGE = { x: (page: number) => 10 + page * 24, y: 37, w: 20, cellH: 9, pitch: 11 };
/** Most representative moment for reduced motion: L committed, autovacuum removed, pages stayed. */
const STILL_MS =
  (RUN.events.findIndex((event) => event.kind === "vacuum" && event.tick === 4) + 1) *
  THUMB.eventMs;

const CELL = {
  live: { fill: PAPER, stroke: INK, dash: undefined },
  held: { fill: STATE.block.soft, stroke: STATE.block.strong, dash: undefined },
  dead: { fill: PAPER, stroke: WIRE, dash: "2 2" },
  free: { fill: "none", stroke: GRID, dash: "2 2" },
} as const;

/**
 * The card loop: PostgreSQL, L holds a snapshot from tick 1 to 4 while every row is updated each
 * tick. Autovacuum at tick 2 removes nothing (amber), the table grows to 5 pages; after COMMIT
 * autovacuum removes the dead tuples, and the free slots are reused without the table shrinking.
 */
export function MvccThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMB_PERIOD_MS, STILL_MS);
  const cursor = thumbCursor(time);
  const state = stateAt(RUN, cursor);
  const span = snapshotSpan(RUN, cursor);
  const pages = Array.from({ length: state.pages }, (_, page) => page);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {span ? (
            <rect
              x={stepX(span.from) - 7}
              y={LANE_Y - 7}
              width={stepX(span.to) - stepX(span.from) + 14}
              height={14}
              rx={7}
              fill={ROLE_FILL.store}
              stroke={GRID}
              strokeWidth={0.8}
            />
          ) : null}
          <TxLane x={4} y={LANE_Y} w={168} label="L" chipWidth={16} fontSize={7.5} />
          <Node x={68} y={61} w={128} h={56} radius={6} role="store" />
          {pages.map((page) => (
            <g key={page}>
              <rect
                x={PAGE.x(page)}
                y={PAGE.y}
                width={PAGE.w}
                height={PAGE.pitch * PER_PAGE + 2}
                rx={2}
                fill="none"
                stroke={GRID}
                strokeWidth={0.8}
              />
              {Array.from({ length: PER_PAGE }, (_, index) => {
                const slot = state.slots[page * PER_PAGE + index];
                const tone = CELL[slot?.kind ?? "free"];
                return (
                  <rect
                    key={index}
                    x={PAGE.x(page) + 2}
                    y={PAGE.y + 2 + index * PAGE.pitch}
                    width={PAGE.w - 4}
                    height={PAGE.cellH}
                    rx={1.5}
                    fill={tone.fill}
                    stroke={tone.stroke}
                    strokeWidth={0.9}
                    strokeDasharray={tone.dash}
                  />
                );
              })}
            </g>
          ))}
          <Label x={152} y={66 - 24 * 0.68 - 8 * 0.75} size={8}>
            {copy.thumb.pages}
          </Label>
          <ValueLabel
            x={152}
            y={66}
            size={24}
            captionSize={8}
            value={state.pages}
            tone={state.held > 0 ? "block" : "on"}
          />
          <path d={`M${stepX(0.5)} ${STRIP_Y}H${stepX(6.5)}`} stroke={WIRE} strokeWidth={1} />
          {RUN.events
            .filter((event) => event.kind === "vacuum")
            .map((event) => {
              const done = event.n <= cursor;
              const held = cleanupHeld(event.state.cleanup);
              return (
                <circle
                  key={event.n}
                  cx={stepX(event.at)}
                  cy={STRIP_Y}
                  r={3.4}
                  fill={done ? (held ? STATE.block.strong : INK) : PAPER}
                  stroke={done ? (held ? STATE.block.strong : INK) : FAINT}
                  strokeWidth={1}
                />
              );
            })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
