import { COPY } from "@/entities/pattern/catalog/lamport-clock/copy";
import {
  eventById,
  PROCESSES,
  run,
  stateAt,
  THUMBNAIL_PARAMS,
  THUMBNAIL_SCENARIO,
  type ProcessName,
} from "@/entities/pattern/catalog/lamport-clock/simulation";
import { eventLabel, eventTone } from "@/entities/pattern/catalog/lamport-clock/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { PAPER, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const TRACE = run(THUMBNAIL_PARAMS);
const X0 = 14;
const X1 = 166;
const LANE_Y: Record<ProcessName, number> = { P1: 26, P2: 60, P3: 94 };

const point = (id: string): Point => {
  const event = eventById(TRACE, id);
  return [X0 + (event.at / TRACE.endsAt) * (X1 - X0), LANE_Y[event.process]];
};

/**
 * The card loop: three process lines, events stamped with Lamport counters, and two messages.
 * Each receive takes a counter past the one its message carries (blue when it jumps).
 */
export function LamportClockThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(time, TRACE.endsAt);
  const state = stateAt(TRACE, now);
  const done = new Set(state.done.map((event) => event.id));

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {PROCESSES.map((name) => (
            <line
              key={name}
              x1={6}
              x2={170}
              y1={LANE_Y[name]}
              y2={LANE_Y[name]}
              stroke={WIRE}
              strokeWidth={1}
            />
          ))}
          {TRACE.messages.map((message) =>
            done.has(message.to) ? (
              <Lane
                key={message.id}
                points={[point(message.from), point(message.to)]}
                tone="on"
                weight={1}
              />
            ) : null,
          )}
          {state.inFlight.map((message) => (
            <Packet
              key={message.id}
              points={[point(message.from), point(message.to)]}
              t={message.t}
              r={3}
            />
          ))}
          {state.done.map((event) => {
            const [cx, cy] = point(event.id);
            const tone = eventTone(TRACE, event);
            return (
              <g key={event.id}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={3.2}
                  fill={tone === "on" ? PAPER : toneColor(tone)}
                  stroke={toneColor(tone)}
                  strokeWidth={1.1}
                />
                <Label
                  x={event.kind === "receive" ? cx + 4 : cx}
                  y={cy - 9}
                  anchor={event.kind === "receive" ? "start" : "middle"}
                  size={8.5}
                  weight={650}
                  mono
                  tone={tone}
                >
                  {eventLabel(event)}
                </Label>
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
