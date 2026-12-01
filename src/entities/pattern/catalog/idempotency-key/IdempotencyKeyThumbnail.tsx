import { COPY } from "@/entities/pattern/catalog/idempotency-key/copy";
import {
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/idempotency-key/simulation";
import {
  chargesOf,
  messagesOf,
  timeMapFor,
  travelled,
} from "@/entities/pattern/catalog/idempotency-key/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import { pointAt, type Point } from "@/shared/sim/geometry";
import { toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card computes its traces once: without, then with a key. */
const RUNS = THUMBNAIL_SCENARIO.runs.map((params) => {
  const trace = runScenario(params);
  return { trace, messages: messagesOf(trace), charges: chargesOf(trace) };
});
/** Both runs share the longer run's axis. */
const MAP = timeMapFor(RUNS[0]?.trace ?? runScenario(THUMBNAIL_SCENARIO.runs[0]));
const X0 = 30;
const X1 = 128;
const x = (ms: number) => X0 + (X1 - X0) * MAP.share(ms);
/** Client and server rows of each run. */
const ROWS = [
  { client: 12, server: 40 },
  { client: 72, server: 100 },
] as const;
/** A rule between the two runs, so each client sits with its own server. */
const SPLIT_Y = 56;
const LOST_AT = 0.55;

/**
 * The card loop: the same lost 201 twice, through the same model and stage helpers as the
 * detail simulation. Without a key the retry charges again (2, red); with one it gets the
 * stored response (1).
 */
export function IdempotencyKeyThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane
            points={[
              [4, SPLIT_Y],
              [172, SPLIT_Y],
            ]}
            tone="idle"
            weight={0.6}
            dashed
            arrow={false}
          />
          {RUNS.map((run, index) => {
            const rows = ROWS[index] ?? ROWS[0];
            const { state } = stateAt(run.trace, time);
            const path = (direction: "request" | "response", from: number, to: number) =>
              (direction === "request"
                ? [
                    [x(from), rows.client],
                    [x(to), rows.server],
                  ]
                : [
                    [x(from), rows.server],
                    [x(to), rows.client],
                  ]) as readonly Point[];
            return (
              <g key={index}>
                {[rows.client, rows.server].map((rowY) => (
                  <Lane
                    key={rowY}
                    points={[
                      [X0, rowY],
                      [X1, rowY],
                    ]}
                    tone="idle"
                    weight={0.7}
                    arrow={false}
                  />
                ))}
                {run.charges.map((charge) =>
                  time >= charge.from ? (
                    <g key={charge.attempt}>
                      <Lane
                        points={[
                          [x(charge.from), rows.server],
                          [x(Math.min(time, charge.at)), rows.server],
                        ]}
                        tone={time >= charge.at ? charge.tone : "on"}
                        weight={2.6}
                        arrow={false}
                      />
                      {time >= charge.at ? (
                        <circle
                          cx={x(charge.at)}
                          cy={rows.server}
                          r={3}
                          fill={toneColor(charge.tone)}
                        />
                      ) : null}
                    </g>
                  ) : null,
                )}
                {run.messages.map((message) => {
                  if (time < message.sentAt) return null;
                  const points = path(message.direction, message.sentAt, message.arrivesAt);
                  const share = travelled(message, time);
                  const reach = message.lost ? Math.min(share, LOST_AT) : share;
                  return (
                    <g key={message.id}>
                      <Lane
                        points={[points[0] ?? [X0, rows.client], pointAt(points, reach)]}
                        tone={message.tone}
                        weight={1}
                        dashed={message.lost}
                        arrow={false}
                      />
                      {message.lost && share >= LOST_AT ? (
                        <Packet points={points} t={LOST_AT} tone="fail" r={3.2} mark="x" />
                      ) : share < 1 ? (
                        <Packet points={points} t={share} tone={message.tone} r={2.4} />
                      ) : null}
                    </g>
                  );
                })}
                <Node
                  x={14}
                  y={rows.client}
                  w={22}
                  h={18}
                  radius={4}
                  role="client"
                  glyph="client"
                  glyphScale={0.45}
                />
                <Node
                  x={14}
                  y={rows.server}
                  w={22}
                  h={18}
                  radius={4}
                  role="service"
                  glyph="service"
                  glyphScale={0.45}
                />
                <Label
                  x={154}
                  y={(rows.client + rows.server) / 2 + 2}
                  size={22}
                  weight={650}
                  tone={state.charges > 1 ? "fail" : state.charges === 1 ? "on" : "idle"}
                  mono
                >
                  {state.charges}
                </Label>
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
