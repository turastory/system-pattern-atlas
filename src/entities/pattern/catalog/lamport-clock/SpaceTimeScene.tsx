import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/lamport-clock/copy";
import {
  eventById,
  HOLD_MS,
  PROCESSES,
  run,
  stateAt,
  totalOrder,
  violations,
  type Params,
  type ProcessName,
} from "@/entities/pattern/catalog/lamport-clock/simulation";
import {
  captionText,
  eventLabel,
  eventTone,
  outcomeOf,
} from "@/entities/pattern/catalog/lamport-clock/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet, TxLane } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { PAPER, STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 52;
const X1 = 336;
const LANE_GAP = 50;
const TOP = 46;
const DOT_R = 4.5;

type Anchor = "start" | "middle" | "end";

/**
 * Where an event's stamp (above) and name (below) go, clear of its message line: a message
 * arrives at a receive from the upper left, so its stamp sits to the right; a message leaves a
 * send to the lower right, so its name sits to the left.
 */
export function labelPlace(
  kind: "local" | "send" | "receive",
  cx: number,
): { stamp: { x: number; anchor: Anchor }; id: { x: number; anchor: Anchor } } {
  const centered = { x: cx, anchor: "middle" as const };
  if (kind === "receive") return { stamp: { x: cx + 5, anchor: "start" }, id: centered };
  if (kind === "send") return { stamp: centered, id: { x: cx - 5, anchor: "end" } };
  return { stamp: centered, id: centered };
}

/**
 * One fixed run as a space-time diagram: a lane per process, time to the right, events as dots
 * with their stamp above, messages as lines from send to receive. A receive whose stamp is not
 * past its send is red; a Lamport receive that jumped is blue. With `showOrder` the events are
 * laid out once more under the lanes in the total order.
 */
export function SpaceTimeScene({ params }: { readonly params: Params }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => run(params), [params]);
  const time = useLoopTime(trace.endsAt + HOLD_MS, trace.endsAt);
  const now = Math.min(time, trace.endsAt);
  const ended = time >= trace.endsAt;
  const state = stateAt(trace, now);
  const lanes = PROCESSES.filter((name) => trace.events.some((event) => event.process === name));
  const laneY = (name: ProcessName) => TOP + lanes.indexOf(name) * LANE_GAP;
  const x = (at: number) => X0 + (at / trace.endsAt) * (X1 - X0);
  const at = (id: string): Point => {
    const event = eventById(trace, id);
    return [x(event.at), laneY(event.process)];
  };
  const lanesEnd = TOP + (lanes.length - 1) * LANE_GAP;
  const orderY = lanesEnd + 46;
  const footY = params.showOrder ? orderY + 40 : lanesEnd + 40;
  const height = footY + 14;
  const late = new Set(violations(trace).map((message) => message.id));
  const done = new Set(state.done.map((event) => event.id));
  const outcome = outcomeOf(trace, copy);

  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {lanes.map((name) => (
        <TxLane
          key={name}
          x={8}
          y={laneY(name)}
          w={X1 - 8 + 8}
          label={name}
          role="service"
          chipWidth={30}
          fontSize={10}
        />
      ))}

      {trace.messages.map((message) => {
        if (!done.has(message.to)) return null;
        const tone = late.has(message.id) ? "fail" : "on";
        return (
          <Lane
            key={message.id}
            points={[at(message.from), at(message.to)]}
            tone={tone}
            weight={1.3}
          />
        );
      })}
      {state.inFlight.map((message) => (
        <Packet key={message.id} points={[at(message.from), at(message.to)]} t={message.t} r={4} />
      ))}
      {trace.phone && done.has(trace.phone[1]) ? (
        <g>
          <Lane points={[at(trace.phone[0]), at(trace.phone[1])]} tone="idle" dashed arrow />
          <Label
            x={(at(trace.phone[0])[0] + at(trace.phone[1])[0]) / 2 - 26}
            y={(at(trace.phone[0])[1] + at(trace.phone[1])[1]) / 2}
            anchor="end"
            size={10}
          >
            {copy.phone}
          </Label>
        </g>
      ) : null}

      {state.done.map((event) => {
        const [cx, cy] = at(event.id);
        const tone = eventTone(trace, event);
        const color = toneColor(tone);
        const place = labelPlace(event.kind, cx);
        return (
          <g key={event.id}>
            <circle
              cx={cx}
              cy={cy}
              r={DOT_R}
              fill={tone === "on" ? PAPER : color}
              stroke={color}
              strokeWidth={1.4}
            />
            <Label
              x={place.stamp.x}
              y={cy - 12}
              anchor={place.stamp.anchor}
              size={10}
              weight={650}
              mono
              tone={tone}
            >
              {eventLabel(event)}
            </Label>
            {event.stamp !== undefined ? (
              <Label x={place.id.x} y={cy + 12} anchor={place.id.anchor} size={9}>
                {event.id}
              </Label>
            ) : null}
          </g>
        );
      })}

      {params.showOrder ? (
        <g>
          <Label x={8} y={orderY - 20} anchor="start" size={10}>
            {copy.order}
          </Label>
          {totalOrder(trace).map((event, index, all) => {
            const w = 30;
            const gap = Math.min(4, (WIDTH - 16 - all.length * w) / Math.max(1, all.length - 1));
            const cx = 8 + w / 2 + index * (w + gap);
            const shown = done.has(event.id) && ended;
            const tone = shown ? eventTone(trace, event) : "idle";
            return (
              <g key={event.id}>
                <rect
                  x={cx - w / 2}
                  y={orderY - 9}
                  width={w}
                  height={18}
                  rx={4}
                  fill={tone === "fail" || tone === "probe" ? STATE[tone].soft : PAPER}
                  stroke={shown ? toneColor(tone === "idle" ? "on" : tone) : WIRE}
                  strokeWidth={1}
                  strokeDasharray={shown ? undefined : "3 2"}
                />
                {shown ? (
                  <Label x={cx} y={orderY} size={9.5} weight={650} mono tone={tone}>
                    {`${event.id}${event.stamp ?? ""}`}
                  </Label>
                ) : null}
              </g>
            );
          })}
        </g>
      ) : null}

      {ended ? (
        <Label x={WIDTH - 8} y={footY} anchor="end" size={11.5} weight={700} tone={outcome.tone}>
          {outcome.text}
        </Label>
      ) : (
        <Label x={WIDTH - 8} y={footY} anchor="end" size={10.5} tone="on">
          {captionText(trace, state.last, copy)}
        </Label>
      )}
    </Diagram>
  );
}
