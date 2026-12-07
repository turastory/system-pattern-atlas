import type { Message, Side } from "@/entities/pattern/catalog/tcp-handshake/simulation";
import { Label, Lane, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { toneColor, WIRE, type Tone } from "@/shared/sim/palette";

/*
 * A sequence diagram: a client and a server lifeline, time running down, and each message as a
 * line from its sender to its receiver. The TLS handshake entry draws with it too.
 */

export interface SequenceLayout {
  readonly clientX: number;
  readonly serverX: number;
  /** y of time 0. */
  readonly top: number;
  readonly pxPerMs: number;
}

/** Handshake segments blue, requests and responses ink, dropped segments red. */
export function messageTone(item: Pick<Message, "kind" | "dropped" | "tone">): Tone {
  if (item.dropped) return "fail";
  if (item.tone) return item.tone;
  return item.kind === "handshake" ? "probe" : "on";
}

export function sequenceY(layout: SequenceLayout, ms: number): number {
  return layout.top + ms * layout.pxPerMs;
}

function sideX(layout: SequenceLayout, side: Side): number {
  return side === "client" ? layout.clientX : layout.serverX;
}

/** The two lifelines from time 0 to `untilMs`. */
export function Lifelines({
  layout,
  untilMs,
}: {
  readonly layout: SequenceLayout;
  readonly untilMs: number;
}) {
  const y1 = layout.top - 6;
  const y2 = sequenceY(layout, untilMs) + 6;
  return (
    <g>
      {[layout.clientX, layout.serverX].map((x) => (
        <path key={x} d={`M${x} ${y1}V${y2}`} stroke={WIRE} strokeWidth={1.4} />
      ))}
    </g>
  );
}

/**
 * Messages sent by `now`: a moving packet while in flight, a finished arrow once received. A
 * dropped message stops three quarters of the way with a cross. With `lineSize` each message's
 * `lines` are written beside its sender, from the send point down.
 */
export function SequenceMessages({
  layout,
  messages,
  now,
  lineSize,
  weight = 1.4,
  packetR = 3.5,
}: {
  readonly layout: SequenceLayout;
  readonly messages: readonly Message[];
  readonly now: number;
  readonly lineSize?: number;
  readonly weight?: number;
  readonly packetR?: number;
}) {
  return (
    <g>
      {messages.map((item) => {
        if (now < item.sendAt) return null;
        const tone = messageTone(item);
        const from: Point = [sideX(layout, item.from), sequenceY(layout, item.sendAt)];
        const to: Point = [
          sideX(layout, item.from === "client" ? "server" : "client"),
          sequenceY(layout, item.arriveAt),
        ];
        const reach = item.dropped ? 0.75 : 1;
        const end: Point = [
          from[0] + (to[0] - from[0]) * reach,
          from[1] + (to[1] - from[1]) * reach,
        ];
        const t = Math.min(1, (now - item.sendAt) / (item.arriveAt - item.sendAt) / reach);
        const tip: Point = [from[0] + (end[0] - from[0]) * t, from[1] + (end[1] - from[1]) * t];
        const textX = item.from === "client" ? from[0] - 6 : from[0] + 6;
        const color = toneColor(tone);
        return (
          <g key={item.id}>
            {t < 1 ? (
              <>
                <Lane points={[from, tip]} tone={tone} weight={weight} arrow={false} />
                <Packet points={[from, tip]} t={1} tone={tone === "on" ? "on" : tone} r={packetR} />
              </>
            ) : (
              <Lane points={[from, end]} tone={tone} weight={weight} arrow={!item.dropped} />
            )}
            {item.dropped && t >= 1 ? (
              <path
                d={`M${end[0] - 4} ${end[1] - 4}L${end[0] + 4} ${end[1] + 4}M${end[0] + 4} ${end[1] - 4}L${end[0] - 4} ${end[1] + 4}`}
                stroke={color}
                strokeWidth={1.8}
              />
            ) : null}
            {lineSize
              ? item.lines.map((line, index) => (
                  <Label
                    key={line}
                    x={textX}
                    y={from[1] + index * lineGap(lineSize)}
                    anchor={item.from === "client" ? "end" : "start"}
                    size={lineSize}
                    weight={index === 0 ? 650 : 400}
                    tone={tone === "on" ? "on" : tone}
                  >
                    {line}
                  </Label>
                ))
              : null}
          </g>
        );
      })}
    </g>
  );
}

/** Distance between two lines written beside a message's sender. */
export function lineGap(lineSize: number): number {
  return Math.ceil(lineSize * 1.35);
}

/** The message most recently sent by `now`, for the caption. */
export function lastSent(messages: readonly Message[], now: number): Message | undefined {
  return messages.filter((item) => item.sendAt <= now).at(-1);
}
