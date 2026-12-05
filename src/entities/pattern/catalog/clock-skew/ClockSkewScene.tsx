import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/clock-skew/copy";
import {
  eventsAt,
  HOLD_MS,
  inFlight,
  PLAY_SCALE,
  playMs,
  run,
  wallClock,
  type NodeName,
  type SceneName,
} from "@/entities/pattern/catalog/clock-skew/simulation";
import {
  captionText,
  eventLabel,
  eventTone,
  labelBelow,
  outcomeOf,
} from "@/entities/pattern/catalog/clock-skew/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet, TxLane } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 226;
const X0 = 62;
const X1 = 336;
const LANE_YS: Record<number, readonly number[]> = { 2: [72, 140], 3: [56, 110, 164] };

/**
 * One fixed run as a timeline: a lane per node with what its clock reads now, a dot per event,
 * messages between lanes, lease and wait bars on the lanes, and a red band under the lanes for
 * the span where two nodes act on the lease. The caption names the step in progress; the outcome shows at the end.
 */
export function ClockSkewScene({ scene }: { readonly scene: SceneName }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => run(scene), [scene]);
  const length = playMs(trace);
  const time = useLoopTime(length + HOLD_MS, length);
  const now = trace.from + Math.min(time, length) / PLAY_SCALE;
  const ended = time >= length;
  const happened = eventsAt(trace, now);
  const outcome = outcomeOf(trace, copy);
  const ys = LANE_YS[trace.nodes.length] ?? LANE_YS[3]!;
  const laneY = (node: NodeName) => ys[trace.nodes.indexOf(node)] ?? 0;
  const x = (t: number) => X0 + ((t - trace.from) / (trace.to - trace.from)) * (X1 - X0);
  const shownTo = Math.min(now, trace.to);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={10.5} weight={650}>
        {copy.header[scene]}
      </Label>
      {trace.overlap && now > trace.overlap.from ? (
        <rect
          x={x(trace.overlap.from)}
          y={(ys[2] ?? 0) + 24}
          width={x(Math.min(now, trace.overlap.to)) - x(trace.overlap.from)}
          height={5}
          rx={2}
          fill={toneColor("fail")}
        />
      ) : null}
      {trace.nodes.map((node) => {
        const clock = trace.clocks[node];
        const skewed =
          clock !== undefined && (clock.offset !== 0 || clock.rate !== 1 || clock.steps.length > 0);
        return (
          <g key={node}>
            <TxLane x={8} y={laneY(node)} w={X1 - 4} label={node} chipWidth={26} fontSize={11} />
            <Label
              x={8}
              y={laneY(node) + 21}
              anchor="start"
              size={8.5}
              mono
              tone={skewed ? "block" : "idle"}
            >
              {clock ? copy.clock(wallClock(clock, Math.round(shownTo))) : copy.reference}
            </Label>
          </g>
        );
      })}

      {trace.bars
        .filter((bar) => bar.from <= now)
        .map((bar) => (
          <rect
            key={`${bar.node}-${bar.from}`}
            x={x(bar.from)}
            y={laneY(bar.node) - 4}
            width={Math.max(0, x(Math.min(now, bar.to)) - x(bar.from))}
            height={8}
            rx={3}
            fill={toneColor(bar.kind === "wait" ? "block" : bar.node === "A" ? "on" : "probe")}
            opacity={0.28}
          />
        ))}

      {trace.messages
        .filter((message) => message.sentAt <= now)
        .map((message) => {
          const points: Point[] = [
            [x(message.sentAt), laneY(message.from)],
            [x(message.arrivesAt), laneY(message.to)],
          ];
          const arrived = now >= message.arrivesAt;
          return (
            <g key={`${message.from}-${message.sentAt}`}>
              <Lane points={points} tone={arrived ? "on" : "idle"} weight={1.2} dashed={!arrived} />
              {inFlight(trace, now)
                .filter((item) => item.sentAt === message.sentAt && item.from === message.from)
                .map((item) => (
                  <Packet key="p" points={points} t={item.t} r={4} />
                ))}
            </g>
          );
        })}

      {happened.map((event, index) => {
        const cx = x(event.at);
        const cy = laneY(event.node);
        const tone = eventTone(event, trace);
        const below = labelBelow(event);
        const anchor = cx > WIDTH - 34 ? "end" : "middle";
        return (
          <g key={index}>
            {event.kind === "step" ? (
              <path d={`M${cx} ${cy - 6}V${cy + 6}`} stroke={toneColor(tone)} strokeWidth={2} />
            ) : (
              <circle cx={cx} cy={cy} r={4} fill={toneColor(tone)} />
            )}
            <Label
              x={anchor === "end" ? cx + 4 : cx}
              y={below ? cy + 14 : cy - 13}
              anchor={anchor}
              size={9.5}
              weight={650}
              mono
              tone={tone}
            >
              {eventLabel(event, copy)}
            </Label>
          </g>
        );
      })}

      <Label x={8} y={214} anchor="start" size={10} mono>
        {copy.time(Math.round(shownTo))}
      </Label>
      {ended ? (
        <Label x={WIDTH - 8} y={214} anchor="end" size={11} weight={700} tone={outcome.tone}>
          {outcome.text}
        </Label>
      ) : (
        <Label x={WIDTH - 8} y={214} anchor="end" size={10.5} tone="on">
          {captionText(happened.at(-1), copy)}
        </Label>
      )}
    </Diagram>
  );
}
