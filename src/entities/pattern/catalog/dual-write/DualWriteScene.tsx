import { useMemo } from "react";

import { COPY, type StageCopy } from "@/entities/pattern/catalog/dual-write/copy";
import {
  inFlightAt,
  PRICES,
  runScenario,
  stateAt,
  type SimulationParams,
  type TraceEvent,
  type Writer,
} from "@/entities/pattern/catalog/dual-write/simulation";
import {
  disagree,
  hopsFor,
  hopTones,
  missedHops,
  OUTCOME_TONE,
  packetsFor,
  stepOrder,
  type Hop,
} from "@/entities/pattern/catalog/dual-write/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
const W = 80;
const H = 46;
const WRITERS: readonly Writer[] = ["A", "B"];

/** The card thumbnail's layout at about twice the size: requests left, stores right. */
const WRITER_AT: Record<Writer, Point> = { A: [50, 60], B: [50, 160] };
const DB: Point = [230, 60];
const INDEX: Point = [230, 160];
const CONNECTOR: Point = [230, 110];

const LANES: Record<Hop, readonly Point[]> = {
  "A-db": [
    [90, 52],
    [188, 52],
  ],
  "A-index": [
    [90, 72],
    [188, 148],
  ],
  "B-db": [
    [90, 148],
    [188, 72],
  ],
  "B-index": [
    [90, 168],
    [188, 168],
  ],
  log: [
    [230, 83],
    [230, 98],
  ],
  sink: [
    [230, 122],
    [230, 137],
  ],
};

/** The model runs in a little over a second; the scene plays it this many times slower. */
const SLOW = 2.5;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_200;

/** What the request in flight does, for the caption under the diagram. */
function captionOf(copy: StageCopy, event: TraceEvent): string {
  const who =
    event.from === "A" || event.from === "B"
      ? copy.writer(event.from)
      : event.from === "sink"
        ? copy.scene.sink
        : copy.connector;
  const price = event.price ?? 0;
  switch (event.kind) {
    case "commit":
      return `${who} COMMIT ${price}`;
    case "rollback":
      return `${who} ${copy.rollback}`;
    case "read-log":
      return `${copy.connector} ${copy.scene.readLog(price)}`;
    case "index-conflict":
      return `${who} ${copy.scene.put(price, event.version)}, ${copy.scene.rejected}`;
    case "redeliver":
      return `${who} ${copy.scene.resend} ${copy.scene.put(price, event.version)}`;
    default:
      return `${who} ${copy.scene.put(price, event.version)}`;
  }
}

/**
 * One fixed run of the dual-write model, looping like a card thumbnail: no controls. Each
 * store's price sits beside it; the caption names the write in flight, and the outcome appears
 * once the run ends.
 */
export function DualWriteScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => runScenario(params), [params]);
  const playMs = trace.endsAt * SLOW;
  const loop = useLoopTime(playMs + HOLD_MS, playMs + 1);
  const time = Math.min(loop / SLOW, trace.endsAt);
  const ended = loop >= playMs;
  const { state } = stateAt(trace, time);
  const packets = packetsFor(trace, time);
  const tones = hopTones(packets);
  const used = hopsFor(params.mode);
  const missed = missedHops(trace, state, stepOrder(params.mode, params.writeOrder));
  const cdc = params.mode === "cdc";
  const apart = ended && disagree(state);
  const current = inFlightAt(trace, time).at(-1);
  const downWriter = state.down.at(-1);
  const caption = current ? captionOf(copy, current) : downWriter ? copy.down(downWriter) : null;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.outcomes[trace.outcome]}>
      {(Object.keys(LANES) as Hop[]).map((hop) =>
        used.includes(hop) ? (
          <Lane
            key={hop}
            points={LANES[hop]}
            tone={tones[hop] ?? "idle"}
            weight={1.4}
            dashed={missed.includes(hop)}
          />
        ) : null,
      )}
      {WRITERS.map((writer) => {
        const [x, y] = WRITER_AT[writer];
        return (
          <Node
            key={writer}
            x={x}
            y={y}
            w={W}
            h={H}
            radius={8}
            role="service"
            glyph="service"
            glyphScale={0.8}
            label={copy.writer(writer)}
            fontSize={11}
            tone={state.down.includes(writer) ? "fail" : undefined}
          />
        );
      })}
      <Label x={50} y={24} size={11} mono>
        {`${copy.price} ${PRICES.A}`}
      </Label>
      <Label x={50} y={200} size={11} mono>
        {`${copy.price} ${PRICES.B}`}
      </Label>

      <Node
        x={DB[0]}
        y={DB[1]}
        w={W}
        h={H}
        radius={8}
        role="store"
        glyph="database"
        glyphScale={0.8}
        label={copy.db}
        fontSize={11}
      />
      <Node
        x={INDEX[0]}
        y={INDEX[1]}
        w={W}
        h={H}
        radius={8}
        role="cache"
        glyph="database"
        glyphScale={0.8}
        label={copy.index}
        fontSize={11}
        tone={apart ? "fail" : undefined}
      />
      {cdc ? (
        <Node
          x={CONNECTOR[0]}
          y={CONNECTOR[1]}
          w={W}
          h={24}
          radius={6}
          role="worker"
          label={copy.connector}
          fontSize={10}
        />
      ) : null}
      {packets.map((packet) => (
        <Packet key={packet.id} points={LANES[packet.hop]} t={packet.t} tone={packet.tone} r={4} />
      ))}

      <Label x={280} y={56} anchor="start" size={18} weight={650} tone="on" mono>
        {state.db.price}
      </Label>
      <Label x={280} y={76} anchor="start" size={10} mono>
        {copy.version(state.db.version)}
      </Label>
      <Label
        x={280}
        y={156}
        anchor="start"
        size={18}
        weight={650}
        tone={apart ? "fail" : "on"}
        mono
      >
        {state.index.price}
      </Label>
      <Label x={280} y={176} anchor="start" size={10} mono>
        {copy.version(state.index.version)}
      </Label>

      {ended ? (
        <Label
          x={342}
          y={230}
          anchor="end"
          size={12}
          weight={700}
          tone={OUTCOME_TONE[trace.outcome]}
        >
          {copy.outcomes[trace.outcome]}
        </Label>
      ) : caption ? (
        <Label x={342} y={230} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      ) : null}
    </Diagram>
  );
}
