import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/hybrid-logical-clock/copy";
import {
  eventsAt,
  HOLD_MS,
  inFlight,
  NODES,
  PLAY_SCALE,
  run,
  type NodeName,
  type Params,
  type Stamped,
} from "@/entities/pattern/catalog/hybrid-logical-clock/simulation";
import {
  captionText,
  eventTone,
  labelSide,
  outcomeOf,
  stampText,
} from "@/entities/pattern/catalog/hybrid-logical-clock/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet, TxLane } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 226;
const LANE_Y: Record<NodeName, number> = { A: 50, B: 106, C: 162 };
const X0 = 56;
const X1 = 338;

/**
 * One fixed run as a space-time diagram: a lane per node with its clock offset, a dot per event
 * labelled with its stamp, and message lines between them. A receive stamped below its send is
 * red; a refused message ends in a red cross.
 */
export function HlcScene({ params }: { readonly params: Params }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => run(params), [params]);
  const playMs = (trace.endsAt - trace.startsAt) * PLAY_SCALE;
  const time = useLoopTime(playMs + HOLD_MS, playMs);
  const now = trace.startsAt + Math.min(time, playMs) / PLAY_SCALE;
  const ended = time >= playMs;
  const happened = eventsAt(trace, now);
  const outcome = outcomeOf(trace, copy);
  const x = (t: number) =>
    X0 + ((t - trace.startsAt) / (trace.endsAt - trace.startsAt)) * (X1 - X0);
  const at = (event: Pick<Stamped, "at" | "node">): Point => [x(event.at), LANE_Y[event.node]];

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} weight={650}>
        {copy.mode[params.mode]}
      </Label>
      {params.maxOffset !== null ? (
        <Label x={WIDTH - 8} y={12} anchor="end" size={10} mono>
          {copy.maxOffset(params.maxOffset)}
        </Label>
      ) : null}
      {NODES.map((node) => (
        <g key={node}>
          <TxLane x={8} y={LANE_Y[node]} w={X1 - 4} label={node} chipWidth={26} fontSize={11} />
          <Label
            x={8}
            y={LANE_Y[node] + 21}
            anchor="start"
            size={8.5}
            mono
            tone={trace.offsets[node] ? "block" : "idle"}
          >
            {copy.clock(trace.offsets[node])}
          </Label>
        </g>
      ))}

      {trace.messages
        .filter((message) => message.sentAt <= now)
        .map((message) => {
          const arrived = now >= message.arrivesAt;
          const receive = trace.events.find((event) => event.id === `${message.id}@${message.to}`)!;
          const points = [
            at({ at: message.sentAt, node: message.from }),
            at({ at: message.arrivesAt, node: message.to }),
          ];
          return (
            <Lane
              key={message.id}
              points={points}
              tone={arrived ? eventTone(receive) : "idle"}
              weight={1.3}
              dashed={!arrived}
            />
          );
        })}
      {inFlight(trace, now).map((message) => (
        <Packet
          key={message.id}
          points={[
            at({ at: message.sentAt, node: message.from }),
            at({ at: message.arrivesAt, node: message.to }),
          ]}
          t={message.t}
          r={4.5}
        />
      ))}

      {happened.map((event) => {
        const [cx, cy] = at(event);
        const tone = eventTone(event);
        const above = labelSide(event, trace) === "above";
        const ahead = event.stamp && params.mode === "hlc" ? event.stamp.l - event.pt : 0;
        return (
          <g key={event.id}>
            {event.refused ? (
              <path
                d={`M${cx - 5} ${cy - 5}L${cx + 5} ${cy + 5}M${cx + 5} ${cy - 5}L${cx - 5} ${cy + 5}`}
                stroke={toneColor("fail")}
                strokeWidth={2}
              />
            ) : (
              <circle cx={cx} cy={cy} r={4} fill={toneColor(tone)} />
            )}
            <Label x={cx} y={above ? cy - 12 : cy + 13} size={10} weight={650} mono tone={tone}>
              {stampText(event.stamp, params.mode, copy)}
            </Label>
            {ahead > 0 ? (
              <Label x={cx} y={above ? cy - 24 : cy + 25} size={8.5} mono tone="block">
                {copy.pt(event.pt)}
              </Label>
            ) : null}
          </g>
        );
      })}

      <Label x={8} y={214} anchor="start" size={10} mono>
        {copy.time(Math.round(now))}
      </Label>
      {ended ? (
        <Label x={WIDTH - 8} y={214} anchor="end" size={11} weight={700} tone={outcome.tone}>
          {outcome.text}
        </Label>
      ) : (
        <Label x={WIDTH - 8} y={214} anchor="end" size={10.5} tone="on">
          {captionText(happened.at(-1), params.mode, copy)}
        </Label>
      )}
    </Diagram>
  );
}
