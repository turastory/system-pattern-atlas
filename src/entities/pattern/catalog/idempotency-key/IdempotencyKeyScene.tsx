import { useMemo } from "react";

import { COPY, type StageCopy } from "@/entities/pattern/catalog/idempotency-key/copy";
import {
  runScenario,
  stateAt,
  type SimulationParams,
  type TraceEvent,
} from "@/entities/pattern/catalog/idempotency-key/simulation";
import {
  chargesOf,
  keyOpsOf,
  messagesOf,
  OUTCOME_TONE,
  timeMapFor,
  travelled,
  type KeyOpKind,
} from "@/entities/pattern/catalog/idempotency-key/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import { pointAt, type Point } from "@/shared/sim/geometry";
import { toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 232;
/** The card thumbnail's sequence chart for one run, at about twice the size, with the key store. */
const X0 = 84;
const X1 = 278;
const ROW = { client: 46, server: 112, store: 172 } as const;
const LOST_AT = 0.55;
/** Every run plays across the chart in the same time, idle stretches compressed. */
const PLAY_MS = 4_800;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/** What the last step of the run did, for the caption under the chart. */
function captionOf(copy: StageCopy, event: TraceEvent): string {
  const attempt = copy.scene.attempt(event.attempt);
  const status = event.status ?? 0;
  switch (event.kind) {
    case "send":
      return `${attempt} ${copy.scene.sent}`;
    case "arrive":
      return `${attempt} ${copy.scene.arrived}`;
    case "charge":
      return `${attempt} ${copy.scene.charged}`;
    case "respond":
      return `${attempt} ${copy.scene.responded(status)}`;
    case "lost":
      return `${attempt} ${status} ${copy.lost}`;
    case "receive":
      return `${attempt} ${copy.scene.received(status)}`;
    case "ignored":
      return `${attempt} ${status} ${copy.ignored}`;
    case "timeout":
      return `${attempt} ${copy.scene.waited}`;
    case "give-up":
      return copy.scene.gaveUp;
    default:
      return `${attempt} ${copy.keyOps[event.kind as KeyOpKind]}`;
  }
}

/**
 * One fixed run of the idempotency key model as a sequence chart, looping like a card
 * thumbnail: no controls. Requests and responses run between the client and server rows, key
 * lookups drop to the key store, and the charge count sits on the right.
 */
export function IdempotencyKeyScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const { trace, map, messages, charges, keyOps } = useMemo(() => {
    const run = runScenario(params);
    return {
      trace: run,
      map: timeMapFor(run),
      messages: messagesOf(run),
      charges: chargesOf(run),
      keyOps: keyOpsOf(run),
    };
  }, [params]);
  const loop = useLoopTime(PLAY_MS + HOLD_MS, PLAY_MS + 1);
  const ended = loop >= PLAY_MS;
  // Model time whose share of the axis is the share of the play time gone by.
  const time = useMemo(() => {
    const target = Math.min(1, loop / PLAY_MS);
    let low = 0;
    let high = map.endMs;
    for (let step = 0; step < 30; step += 1) {
      const middle = (low + high) / 2;
      if (map.share(middle) < target) low = middle;
      else high = middle;
    }
    return high;
  }, [loop, map]);
  const x = (ms: number) => X0 + (X1 - X0) * map.share(ms);
  const { state, index } = stateAt(trace, time);
  const keyed = params.idempotencyKey;
  const last = trace.events[index];
  const caption = last ? captionOf(copy, last) : null;
  const chargeTone = state.charges > 1 ? "fail" : state.charges === 1 ? "on" : "idle";
  const rows = keyed ? [ROW.client, ROW.server, ROW.store] : [ROW.client, ROW.server];

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.outcomes[trace.outcome]}>
      {(
        [
          [ROW.client, copy.client],
          [ROW.server, copy.server],
          ...(keyed ? [[ROW.store, copy.scene.store] as const] : []),
        ] as const
      ).map(([rowY, name]) => (
        <Label key={rowY} x={8} y={rowY + 1} anchor="start" size={10}>
          {name}
        </Label>
      ))}
      {rows.map((rowY) => (
        <Lane
          key={rowY}
          points={[
            [X0, rowY],
            [X1, rowY],
          ]}
          tone="idle"
          weight={0.9}
          arrow={false}
        />
      ))}

      {keyOps.map((op) =>
        time >= op.at ? (
          <g key={`${op.kind}-${op.at}`}>
            <Lane
              points={[
                [x(op.at), ROW.server],
                [x(op.at), ROW.store],
              ]}
              tone={op.tone}
              weight={1}
              dashed={!op.write}
              arrow={false}
            />
            <circle cx={x(op.at)} cy={ROW.store} r={3.2} fill={toneColor(op.tone)} />
          </g>
        ) : null,
      )}

      {charges.map((charge) =>
        time >= charge.from ? (
          <g key={charge.attempt}>
            <Lane
              points={[
                [x(charge.from), ROW.server],
                [x(Math.min(time, charge.at)), ROW.server],
              ]}
              tone={time >= charge.at ? charge.tone : "on"}
              weight={4}
              arrow={false}
            />
            {time >= charge.at ? (
              <circle cx={x(charge.at)} cy={ROW.server} r={5} fill={toneColor(charge.tone)} />
            ) : null}
          </g>
        ) : null,
      )}

      {messages.map((message) => {
        if (time < message.sentAt) return null;
        const points: readonly Point[] =
          message.direction === "request"
            ? [
                [x(message.sentAt), ROW.client],
                [x(message.arrivesAt), ROW.server],
              ]
            : [
                [x(message.sentAt), ROW.server],
                [x(message.arrivesAt), ROW.client],
              ];
        const share = travelled(message, time);
        const reach = message.lost ? Math.min(share, LOST_AT) : share;
        return (
          <g key={message.id}>
            <Lane
              points={[points[0] ?? [X0, ROW.client], pointAt(points, reach)]}
              tone={message.tone}
              weight={1.4}
              dashed={message.lost}
              arrow={false}
            />
            {message.lost && share >= LOST_AT ? (
              <Packet points={points} t={LOST_AT} tone="fail" r={5} mark="x" />
            ) : share < 1 ? (
              <Packet points={points} t={share} tone={message.tone} r={4} />
            ) : null}
          </g>
        );
      })}

      <Label x={318} y={64} size={10}>
        {copy.charges}
      </Label>
      <Label x={318} y={96} size={28} weight={650} tone={chargeTone} mono>
        {state.charges}
      </Label>
      {keyed ? (
        <Label x={318} y={176} size={10} mono>
          {copy.keyRows[state.keyRow]}
        </Label>
      ) : null}

      {ended ? (
        <Label
          x={342}
          y={220}
          anchor="end"
          size={12}
          weight={700}
          tone={OUTCOME_TONE[trace.outcome]}
        >
          {copy.outcomes[trace.outcome]}
        </Label>
      ) : caption ? (
        <Label x={342} y={220} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      ) : null}
    </Diagram>
  );
}
