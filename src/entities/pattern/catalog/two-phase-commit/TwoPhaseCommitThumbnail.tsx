import { COPY } from "@/entities/pattern/catalog/two-phase-commit/copy";
import {
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/two-phase-commit/simulation";
import {
  elapsed,
  messagesOf,
  ROWS,
  spansOf,
  timeMapFor,
  travelled,
  writerCallsOf,
  type Row,
} from "@/entities/pattern/catalog/two-phase-commit/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import { pointAt, type Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card computes its trace once. */
const [PARAMS] = THUMBNAIL_SCENARIO.runs;
const TRACE = runScenario(PARAMS);
const MESSAGES = messagesOf(TRACE);
const SPANS = spansOf(TRACE);
const CALLS = writerCallsOf(TRACE);
const MAP = timeMapFor(TRACE);
const CRASH = TRACE.events.find((event) => event.kind === "crash");
const DOWN = SPANS.find((span) => span.kind === "down");

/** The detail stage's sequence chart, scaled down: four rows, time to the right. */
const Y: Record<Row, number> = { coordinator: 17, "accounts-1": 45, "accounts-2": 69, writer: 95 };
const NODE_X = 20;
const X0 = 38;
const X1 = 170;
const BAR = 3.5;
const x = (ms: number) => X0 + (X1 - X0) * MAP.share(ms);

/**
 * The card loop: the same model and stage helpers as the detail simulation. Both participants
 * vote yes, the coordinator crashes (red), both stay in doubt holding their locks (amber bars)
 * and the writer waits (amber) until the restarted coordinator rolls them back.
 */
export function TwoPhaseCommitThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const { state } = stateAt(TRACE, time);
  const down = state.coordinator.status === "down";
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map((row) => (
            <Lane
              key={row}
              points={[
                [X0, Y[row]],
                [X1, Y[row]],
              ]}
              tone="idle"
              weight={0.8}
              arrow={false}
            />
          ))}
          {SPANS.map((span) =>
            time >= span.from ? (
              <Lane
                key={`${span.row}-${span.kind}`}
                points={[
                  [x(span.from), Y[span.row]],
                  [x(Math.min(time, span.to)), Y[span.row]],
                ]}
                tone={span.kind === "working" ? "idle" : span.tone}
                weight={BAR}
                arrow={false}
              />
            ) : null,
          )}
          {CALLS.map((call) =>
            time >= call.at ? (
              <Lane
                key={`${call.direction}-${call.at}`}
                points={
                  call.direction === "request"
                    ? [
                        [x(call.at), Y.writer - 3],
                        [x(call.at), Y["accounts-2"] + 3],
                      ]
                    : [
                        [x(call.at), Y["accounts-2"] + 3],
                        [x(call.at), Y.writer - 3],
                      ]
                }
                tone={call.tone}
                weight={0.9}
                arrow={false}
              />
            ) : null,
          )}
          {MESSAGES.map((message) => {
            if (time < message.sentAt) return null;
            const path: readonly Point[] = [
              [x(message.sentAt), Y[message.from as Row]],
              [x(message.arrivesAt), Y[message.to as Row]],
            ];
            const share = travelled(message, time);
            return (
              <g key={message.id}>
                <Lane
                  points={[path[0] ?? [0, 0], pointAt(path, share)]}
                  tone={message.tone}
                  weight={0.9}
                  arrow={false}
                />
                {share < 1 ? <Packet points={path} t={share} tone={message.tone} r={2.4} /> : null}
              </g>
            );
          })}
          {CRASH && time >= CRASH.at ? (
            <Packet
              points={[
                [x(CRASH.at), Y.coordinator],
                [x(CRASH.at), Y.coordinator],
              ]}
              t={0}
              tone="fail"
              r={4}
              mark="x"
            />
          ) : null}
          {ROWS.map((row) => {
            const tone =
              row === "coordinator"
                ? down
                  ? "fail"
                  : undefined
                : row === "writer"
                  ? state.writer === "waiting"
                    ? "block"
                    : undefined
                  : state.participants[row].status === "prepared"
                    ? "block"
                    : undefined;
            const countdown =
              row === "coordinator" && down && DOWN
                ? 1 - elapsed(DOWN, time) / (DOWN.to - DOWN.from)
                : undefined;
            return (
              <Node
                key={row}
                x={NODE_X}
                y={Y[row]}
                w={20}
                h={16}
                radius={4}
                role={row === "coordinator" ? "gate" : row === "writer" ? "client" : "store"}
                glyph={row === "coordinator" ? "worker" : row === "writer" ? "client" : "database"}
                glyphScale={0.45}
                {...(tone ? { tone } : {})}
                {...(countdown === undefined ? {} : { countdown })}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
