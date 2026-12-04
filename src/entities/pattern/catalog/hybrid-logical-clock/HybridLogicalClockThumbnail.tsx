import { COPY } from "@/entities/pattern/catalog/hybrid-logical-clock/copy";
import {
  eventsAt,
  inFlight,
  PLAY_SCALE,
  run,
  THUMBNAIL_PARAMS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/hybrid-logical-clock/simulation";
import { labelSide, stampText } from "@/entities/pattern/catalog/hybrid-logical-clock/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet, TxLane } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { INK } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const TRACE = run(THUMBNAIL_PARAMS);
const LANE_Y = { A: 36, B: 80 } as const;
const X0 = 30;
const X1 = 170;

const x = (t: number) =>
  X0 +
  ((t - THUMBNAIL_SCENARIO.from) / (THUMBNAIL_SCENARIO.until - THUMBNAIL_SCENARIO.from)) *
    (X1 - X0);

/**
 * The card loop: A sends m1 stamped 120,0 to B, whose clock reads 110 when it arrives. B stamps
 * the receive 120,1, after the send, and its next event at clock 135 starts over at 135,0.
 */
export function HybridLogicalClockThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = THUMBNAIL_SCENARIO.from + Math.min(time, THUMBNAIL_SCENARIO.stillAtMs) / PLAY_SCALE;
  const events = eventsAt(TRACE, now).filter((event) => event.node !== "C");
  const m1 = TRACE.messages.find((message) => message.id === "m1")!;
  const line: readonly Point[] = [
    [x(m1.sentAt), LANE_Y.A],
    [x(m1.arrivesAt), LANE_Y.B],
  ];

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(["A", "B"] as const).map((node) => (
            <g key={node}>
              <TxLane x={4} y={LANE_Y[node]} w={X1} label={node} chipWidth={18} fontSize={9} />
              <Label
                x={13}
                y={LANE_Y[node] + 16}
                size={7}
                mono
                tone={node === "B" ? "block" : "idle"}
              >
                {TRACE.offsets[node] === 0 ? "0" : String(TRACE.offsets[node])}
              </Label>
            </g>
          ))}
          {now >= m1.sentAt ? (
            <Lane
              points={line}
              tone={now >= m1.arrivesAt ? "on" : "idle"}
              weight={1}
              dashed={now < m1.arrivesAt}
            />
          ) : null}
          {inFlight(TRACE, now)
            .filter((message) => message.id === "m1")
            .map((message) => (
              <Packet key={message.id} points={line} t={message.t} r={3.2} />
            ))}
          {events.map((event) => {
            const cx = x(event.at);
            const cy = LANE_Y[event.node as "A" | "B"];
            const above = labelSide(event, TRACE) === "above";
            const ahead = event.stamp ? event.stamp.l - event.pt : 0;
            return (
              <g key={event.id}>
                <circle cx={cx} cy={cy} r={2.8} fill={INK} />
                <Label x={cx} y={above ? cy - 9 : cy + 10} size={8} weight={650} mono tone="on">
                  {stampText(event.stamp, "hlc", copy)}
                </Label>
                {ahead > 0 ? (
                  <Label x={cx} y={cy + 21} size={7} mono tone="block">
                    {copy.pt(event.pt)}
                  </Label>
                ) : null}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
