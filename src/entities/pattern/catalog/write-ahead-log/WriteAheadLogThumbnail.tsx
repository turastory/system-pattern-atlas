import { COPY } from "@/entities/pattern/catalog/write-ahead-log/copy";
import {
  simulate,
  THUMBNAIL,
  type Frame,
} from "@/entities/pattern/catalog/write-ahead-log/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, PAPER, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = simulate(THUMBNAIL);
const LAST = RUN.frames.length - 1;
const STEP_MS = 800;
const PERIOD_MS = STEP_MS * LAST + 2_000;
/** Reduced motion: recovery has replayed the WAL into the data file. */
const STILL_MS = STEP_MS * LAST;
const PAGES = ["A", "B"] as const;
const ROW = { memory: 22, disk: 56, log: 90 } as const;

/**
 * The card loop: T1 changes pages A and B in memory, COMMIT flushes only the WAL, the server
 * crashes and memory is gone, and recovery replays the WAL into the data file.
 */
export function WriteAheadLogThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(PERIOD_MS, STILL_MS);
  const cursor = Math.min(LAST, Math.floor(time / STEP_MS));
  const frame = RUN.frames[cursor] as Frame;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Label x={6} y={ROW.disk} anchor="start" size={7.5}>
            {copy.thumb.disk}
          </Label>
          <Label x={6} y={ROW.log} anchor="start" size={7.5}>
            {copy.thumb.log}
          </Label>
          {PAGES.map((page, index) => {
            const x = 66 + index * 40;
            const memory = frame.memory[page];
            const disk = frame.disk[page]?.value ?? 0;
            return (
              <g key={page}>
                <rect
                  x={x - 16}
                  y={ROW.memory - 9}
                  width={32}
                  height={18}
                  rx={3}
                  fill={memory ? (memory.dirty ? STATE.block.soft : PAPER) : "none"}
                  stroke={memory ? (memory.dirty ? STATE.block.strong : INK) : WIRE}
                  strokeDasharray={memory ? undefined : "2 2"}
                  strokeWidth={1}
                />
                <Label x={x} y={ROW.memory + 0.5} size={8} tone={memory ? "on" : "idle"} mono>
                  {memory ? `${page}=${memory.value}` : page}
                </Label>
                <rect
                  x={x - 16}
                  y={ROW.disk - 9}
                  width={32}
                  height={18}
                  rx={3}
                  fill={PAPER}
                  stroke={INK}
                  strokeWidth={1}
                />
                <Label x={x} y={ROW.disk + 0.5} size={8} tone="on" mono>
                  {`${page}=${disk}`}
                </Label>
              </g>
            );
          })}
          {frame.log.records.map((record, index) => {
            const flushed = record.lsn <= frame.log.flushed;
            return (
              <rect
                key={record.lsn}
                x={50 + index * 22}
                y={ROW.log - 6}
                width={18}
                height={12}
                rx={2}
                fill={flushed ? INK : STATE.block.soft}
                stroke={flushed ? INK : STATE.block.strong}
                strokeWidth={1}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
