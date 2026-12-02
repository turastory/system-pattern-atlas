import { useMemo } from "react";

import { COPY, type StageCopy } from "@/entities/pattern/catalog/two-phase-commit/copy";
import {
  runScenario,
  stateAt,
  type SimulationParams,
  type StageState,
} from "@/entities/pattern/catalog/two-phase-commit/simulation";
import {
  elapsed,
  ENDING_TONE,
  endingOf,
  messagesOf,
  ROWS,
  spansOf,
  stepsOf,
  timeMapFor,
  travelled,
  writerCallsOf,
  type Row,
  type Step,
} from "@/entities/pattern/catalog/two-phase-commit/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import { pointAt, type Point } from "@/shared/sim/geometry";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 250;

/** The card thumbnail's sequence chart, about twice the size, with row names and states. */
const Y: Record<Row, number> = {
  coordinator: 40,
  "accounts-1": 96,
  "accounts-2": 144,
  writer: 196,
};
const NODE_X = 20;
/** Row names and states sit in the left column, clear of the message lines. */
const TEXT_X = 44;
const X0 = 112;
const X1 = 340;
const BAR = 6;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_200;
/** How long a step names itself in the caption before an outage takes the caption back. */
const LIT_MS = 600;

function stepCaption(step: Step, params: SimulationParams, copy: StageCopy): string {
  const story = copy.story;
  switch (step.kind) {
    case "prepare":
      return story.prepare;
    case "vote":
      return step.decision === "abort" ? story.voteNo : story.votesYes;
    case "log":
      return story.log((step.decision ?? "commit").toUpperCase());
    case "crash":
      return story.crash;
    case "restart":
      return params.crashAt === "before-decision"
        ? story.restartPresumed
        : story.restartLogged("COMMIT");
    case "phase2":
      return story.phase2(step.decision === "commit" ? copy.commitPrepared : copy.rollbackPrepared);
    case "wait":
      return story.wait;
    case "granted":
      return story.granted;
    case "timeout":
      return story.timeout;
  }
}

function rowName(row: Row, copy: StageCopy): string {
  if (row === "coordinator") return copy.coordinator;
  if (row === "writer") return copy.writer;
  return row;
}

function rowState(
  row: Row,
  state: StageState,
  copy: StageCopy,
): { text: string; tone: Tone } | null {
  if (row === "coordinator") {
    if (state.coordinator.status === "down") return { text: copy.crash, tone: "fail" };
    const logged = state.coordinator.logged;
    return logged ? { text: copy.story.log(logged.toUpperCase()), tone: "on" } : null;
  }
  if (row === "writer") {
    if (state.writer === "idle") return null;
    return {
      text: copy.writerStatus[state.writer],
      tone: state.writer === "waiting" ? "block" : state.writer === "timed-out" ? "fail" : "on",
    };
  }
  const status = state.participants[row].status;
  if (status === "working") return null;
  return { text: copy.statusShort[status], tone: status === "prepared" ? "block" : "on" };
}

/**
 * One fixed two-phase commit run, looping like the card thumbnail: no controls. Row locks are
 * bars (grey while working, amber while in doubt), messages are slanted lines, the caption
 * names the step in progress and the ending appears once the run is over.
 */
export function TwoPhaseCommitScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const drawn = useMemo(() => {
    const trace = runScenario(params);
    return {
      trace,
      messages: messagesOf(trace),
      spans: spansOf(trace),
      calls: writerCallsOf(trace),
      steps: stepsOf(trace),
      map: timeMapFor(trace),
    };
  }, [params]);
  const { trace, messages, spans, calls, steps, map } = drawn;
  const time = useLoopTime(trace.endsAt + HOLD_MS, trace.endsAt + 1);
  const { state } = stateAt(trace, time);
  const x = (ms: number) => X0 + (X1 - X0) * map.share(ms);
  const down = state.coordinator.status === "down";
  const downSpan = spans.find((span) => span.kind === "down");
  const crash = trace.events.find((event) => event.kind === "crash");
  const logged = trace.events.find((event) => event.kind === "log-decision");
  const ended = time >= trace.endsAt;
  const ending = endingOf(trace);

  const current = steps.findLast((step) => step.at <= time);
  const caption =
    current && (time - current.at < LIT_MS || !down)
      ? stepCaption(current, params, copy)
      : down
        ? copy.down
        : null;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.endings[ending]}>
      {ROWS.map((row) => (
        <Lane
          key={row}
          points={[
            [X0, Y[row]],
            [X1, Y[row]],
          ]}
          tone="idle"
          weight={1}
          arrow={false}
        />
      ))}
      {spans.map((span) =>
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
      {logged && time >= logged.at ? (
        <Packet
          points={[
            [x(logged.at), Y.coordinator],
            [x(logged.at), Y.coordinator],
          ]}
          t={0}
          tone="on"
          r={4}
        />
      ) : null}
      {calls.map((call) =>
        time >= call.at ? (
          <Lane
            key={`${call.direction}-${call.at}`}
            points={
              call.direction === "request"
                ? [
                    [x(call.at), Y.writer - 6],
                    [x(call.at), Y["accounts-2"] + 6],
                  ]
                : [
                    [x(call.at), Y["accounts-2"] + 6],
                    [x(call.at), Y.writer - 6],
                  ]
            }
            tone={call.tone}
            weight={1.4}
            dashed={call.direction === "timeout"}
            arrow={call.direction !== "timeout"}
          />
        ) : null,
      )}
      {messages.map((message) => {
        if (time < message.sentAt) return null;
        const path: readonly Point[] = [
          [x(message.sentAt), Y[message.from as Row]],
          [x(message.arrivesAt), Y[message.to as Row]],
        ];
        const share = travelled(message, time);
        const head = pointAt(path, share);
        return (
          <g key={message.id}>
            <Lane
              points={[path[0] ?? head, head]}
              tone={message.tone}
              weight={1.6}
              arrow={share >= 1}
            />
            {share < 1 ? <Packet points={path} t={share} tone={message.tone} r={4} /> : null}
          </g>
        );
      })}
      {crash && time >= crash.at ? (
        <Packet
          points={[
            [x(crash.at), Y.coordinator],
            [x(crash.at), Y.coordinator],
          ]}
          t={0}
          tone="fail"
          r={6}
          mark="x"
        />
      ) : null}
      {ROWS.map((row) => {
        const status = rowState(row, state, copy);
        const tone: Tone | undefined =
          row === "coordinator"
            ? down
              ? "fail"
              : undefined
            : row === "writer"
              ? state.writer === "waiting"
                ? "block"
                : state.writer === "timed-out"
                  ? "fail"
                  : undefined
              : state.participants[row].status === "prepared"
                ? "block"
                : undefined;
        const countdown =
          row === "coordinator" && down && downSpan
            ? 1 - elapsed(downSpan, time) / (downSpan.to - downSpan.from)
            : undefined;
        return (
          <g key={row}>
            <Node
              x={NODE_X}
              y={Y[row]}
              w={26}
              h={24}
              radius={6}
              role={row === "coordinator" ? "gate" : row === "writer" ? "client" : "store"}
              glyph={row === "coordinator" ? "worker" : row === "writer" ? "client" : "database"}
              glyphScale={0.6}
              {...(tone ? { tone } : {})}
              {...(countdown === undefined ? {} : { countdown })}
            />
            <Label
              x={TEXT_X}
              y={Y[row] - 4}
              anchor="start"
              size={10}
              weight={600}
              mono={row === "accounts-1" || row === "accounts-2"}
            >
              {rowName(row, copy)}
            </Label>
            {status ? (
              <Label x={TEXT_X} y={Y[row] + 10} anchor="start" size={9.5} tone={status.tone}>
                {status.text}
              </Label>
            ) : null}
          </g>
        );
      })}

      {ended ? (
        <Label x={X1} y={238} anchor="end" size={12} weight={700} tone={ENDING_TONE[ending]}>
          {copy.endings[ending]}
        </Label>
      ) : caption ? (
        <Label x={X1} y={238} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      ) : null}
    </Diagram>
  );
}
