import { COPY } from "@/entities/pattern/catalog/clock-skew/copy";
import {
  eventsAt,
  inFlight,
  PLAY_SCALE,
  run,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/clock-skew/simulation";
import { eventLabel, eventTone } from "@/entities/pattern/catalog/clock-skew/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet, TxLane } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const TRACE = run(THUMBNAIL_SCENARIO.scene);
const LANE_Y = { A: 28, B: 60, S: 94 } as const;
const X0 = 30;
const X1 = 160;
const x = (t: number) => X0 + ((t - TRACE.from) / (TRACE.to - TRACE.from)) * (X1 - X0);

/**
 * The card loop: A writes x=1 stamped 100 and S stores it; B writes x=2 30 later, but its clock
 * is 50 behind, so the write is stamped 80 and S drops it (the value turns red on S's lane).
 */
export function ClockSkewThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = TRACE.from + Math.min(time, THUMBNAIL_SCENARIO.stillAtMs) / PLAY_SCALE;
  const events = eventsAt(TRACE, now);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {TRACE.nodes.map((node) => (
            <g key={node}>
              <TxLane x={4} y={LANE_Y[node]} w={X1 + 8} label={node} chipWidth={18} fontSize={9} />
              {node === "B" ? (
                <Label x={13} y={LANE_Y.B + 15} size={7} mono tone="block">
                  -50
                </Label>
              ) : null}
            </g>
          ))}
          {TRACE.messages
            .filter((message) => message.sentAt <= now)
            .map((message) => {
              const points: Point[] = [
                [x(message.sentAt), LANE_Y[message.from]],
                [x(message.arrivesAt), LANE_Y[message.to]],
              ];
              return (
                <Lane
                  key={message.sentAt}
                  points={points}
                  tone={now >= message.arrivesAt ? "on" : "idle"}
                  weight={1}
                  dashed={now < message.arrivesAt}
                />
              );
            })}
          {inFlight(TRACE, now).map((message) => (
            <Packet
              key={message.sentAt}
              points={[
                [x(message.sentAt), LANE_Y[message.from]],
                [x(message.arrivesAt), LANE_Y[message.to]],
              ]}
              t={message.t}
              r={3}
            />
          ))}
          {events.map((event, index) => {
            const cx = x(event.at);
            const cy = LANE_Y[event.node];
            const tone = eventTone(event, TRACE);
            return (
              <g key={index}>
                <circle cx={cx} cy={cy} r={2.8} fill={toneColor(tone)} />
                <Label
                  x={cx}
                  y={event.kind === "apply" ? cy + 10 : cy - 9}
                  size={8}
                  weight={650}
                  mono
                  tone={tone}
                >
                  {event.kind === "apply" ? event.value : eventLabel(event, copy)}
                </Label>
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
