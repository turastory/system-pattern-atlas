import { COPY } from "@/entities/pattern/catalog/chatty-io/copy";
import {
  BATCH_COLOR,
  CHATTY_COLOR,
  callShare,
  EMPTY_COLOR,
  THUMB,
} from "@/entities/pattern/catalog/chatty-io/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_TIMING in simulation.ts, kept here so cards skip the model. */
const PLAY_MS = 4_200;
const PERIOD_MS = PLAY_MS + 1_800;
const STILL_AT_MS = PLAY_MS + 100;

const APP_X = 30;
const SERVICE_X = 150;

/** A packet on its way out (first half of the call) and back (second half). */
function packetX(share: number): number {
  const leg = share < 0.5 ? share * 2 : (1 - share) * 2;
  return APP_X + leg * (SERVICE_X - APP_X);
}

function Lane({
  y,
  label,
  calls,
  nowMs,
  color,
  size,
}: {
  y: number;
  label: string;
  calls: readonly (readonly [number, number])[];
  nowMs: number;
  color: string;
  size: number;
}) {
  const started = calls.filter(([start]) => nowMs >= start).length;
  const active = calls.find(([start, end]) => nowMs >= start && nowMs < end);
  const isDone = nowMs >= calls.at(-1)![1];
  return (
    <g>
      <Label x={10} y={y - 13} anchor="start" size={8} mono tone="on">
        {label}
      </Label>
      <Label
        x={166}
        y={y - 13}
        anchor="end"
        size={8}
        mono
        weight={700}
        tone={isDone ? "on" : "block"}
      >
        {String(started)}
      </Label>
      <line x1={APP_X} x2={SERVICE_X} y1={y} y2={y} stroke={EMPTY_COLOR} strokeWidth={0.8} />
      <rect x={APP_X - 8} y={y - 6} width={8} height={12} fill={EMPTY_COLOR} />
      <rect x={SERVICE_X} y={y - 6} width={8} height={12} fill={EMPTY_COLOR} />
      {active ? (
        <rect
          x={packetX(callShare(active[0], active[1], nowMs)) - size / 2}
          y={y - size / 2}
          width={size}
          height={size}
          rx={1}
          fill={color}
        />
      ) : null}
      {isDone ? <circle cx={APP_X - 4} cy={y} r={3} fill={color} /> : null}
    </g>
  );
}

/**
 * The card loop: the same 8 items fetched with 8 small requests one after another (top, amber)
 * and with one request (bottom, ink), over the model's 2 ms round trip. The number at the right
 * counts the requests sent.
 */
export function ChattyIoThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const nowMs = Math.min(1, elapsed / PLAY_MS) * THUMB.axisMs;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane
            y={40}
            label={copy.lanes.oneByOne}
            calls={THUMB.oneByOne}
            nowMs={nowMs}
            color={CHATTY_COLOR}
            size={5}
          />
          <Lane
            y={84}
            label={copy.lanes.together}
            calls={[THUMB.together]}
            nowMs={nowMs}
            color={BATCH_COLOR}
            size={9}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
