import { useMemo, useRef, useState } from "react";

import { COPY, type StageCopy } from "@/entities/pattern/catalog/two-phase-commit/copy";
import {
  geometryOf,
  isParticipantRow,
  MONO_STEPS,
  narrowLayout,
  placeLabels,
  rowLabelY,
  rowName,
  stepName,
  wideLayout,
  type Anchor,
} from "@/entities/pattern/catalog/two-phase-commit/layout";
import type { Spot } from "@/entities/pattern/catalog/two-phase-commit/placement";
import {
  CONFIG_NAMES,
  CRASH_POINTS,
  DEFAULT_PARAMS,
  PARTICIPANTS,
  runScenario,
  stateAt,
  type CrashPoint,
  type ParticipantName,
  type SimulationParams,
} from "@/entities/pattern/catalog/two-phase-commit/simulation";
import {
  elapsed,
  ENDING_TONE,
  endingOf,
  messagesOf,
  ROWS,
  spansOf,
  stepsOf,
  ticksFor,
  timeMapFor,
  travelled,
  writerCallsOf,
  type Ending,
  type Row,
  type Span,
  type Step,
} from "@/entities/pattern/catalog/two-phase-commit/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet, StepBadge, ValueLabel } from "@/shared/sim/diagram";
import { pointAt } from "@/shared/sim/geometry";
import {
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  RangeControl,
  Segmented,
} from "@/shared/sim/panel";
import { INK, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** Time the stage keeps showing the end of a run before the clock stops. */
const END_PAUSE_MS = 800;
/** How long a healthy step stays lit after it happens. */
const LIT_MS = 600;

const STATUS_TONE: Record<Tone, StageStatus["tone"]> = {
  idle: "ok",
  on: "ok",
  fail: "fail",
  block: "block",
  probe: "probe",
};

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

export function TwoPhaseCommitDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);
  const [now, setNow] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const trace = useMemo(() => runScenario(params), [params]);
  const endings = useMemo(
    () =>
      Object.fromEntries(
        CRASH_POINTS.map((crashAt) => [crashAt, endingOf(runScenario({ ...params, crashAt }))]),
      ) as Record<CrashPoint, Ending>,
    [params],
  );
  const drawn = useMemo(
    () => ({
      messages: messagesOf(trace),
      spans: spansOf(trace),
      calls: writerCallsOf(trace),
      steps: stepsOf(trace),
      map: timeMapFor(trace),
    }),
    [trace],
  );
  const endAt = trace.endsAt + END_PAUSE_MS;
  const { state } = stateAt(trace, now);
  const finished = now >= trace.endsAt;
  const ending = endingOf(trace);
  const down = state.coordinator.status === "down";

  const status: StageStatus | null = finished
    ? { text: copy.endings[ending], tone: STATUS_TONE[ENDING_TONE[ending]] }
    : down
      ? { text: copy.down, tone: "fail" }
      : null;

  // The model is a fixed schedule queried at any time, so the clock moves continuously.
  useStageClock((ms) => setNow((current) => Math.min(current + ms, endAt)), now, status);

  const restart = (change: Partial<SimulationParams>) => {
    setParams((current) => ({ ...current, ...change }));
    setNow(0);
  };

  const L = narrow ? narrowLayout() : wideLayout();
  const { x, messagePath, callPath } = geometryOf(L, drawn.map);
  const y = L.rows;
  const crash = trace.events.find((event) => event.kind === "crash");
  const logged = trace.events.find((event) => event.kind === "log-decision");
  const inDoubtTag = drawn.spans.find(
    (span) => span.row === "accounts-2" && span.kind === "in-doubt",
  );

  // Placement runs once per run and stage size: it samples every line.
  const spots = useMemo(
    () => placeLabels(narrow ? narrowLayout() : wideLayout(), drawn, trace, copy),
    [narrow, drawn, trace, copy],
  );
  const stepSpots = spots.slice(0, drawn.steps.length);
  const tagSpot: Spot | undefined = inDoubtTag ? spots[drawn.steps.length] : undefined;

  /** A step is lit while its message travels or right after it happens; state tones stay. */
  const stepTone = (step: Step): Tone => {
    const until = step.message ? step.message.arrivesAt : step.at + LIT_MS;
    if (now <= until) return step.tone;
    return step.tone === "on" || step.tone === "idle" ? "idle" : step.tone;
  };

  const spanOf = (row: Row, kind: Span["kind"]) =>
    drawn.spans.find((span) => span.row === row && span.kind === kind);
  const downSpan = spanOf("coordinator", "down");
  const waitSpan = spanOf("writer", "waiting");

  const participantTone = (name: ParticipantName): Tone | undefined =>
    state.participants[name].status === "prepared" ? "block" : undefined;
  const writerTone: Tone | undefined =
    state.writer === "waiting" ? "block" : state.writer === "timed-out" ? "fail" : undefined;
  const recovered = trace.events.find((event) => event.kind === "recover");
  const presumed =
    recovered !== undefined && now >= recovered.at && params.crashAt === "before-decision";

  const ticks = ticksFor(drawn.map, narrow ? 1000 : 500);

  const values: Record<Row, { value: string; tone: Tone; sub?: string; subTone?: Tone }> = {
    coordinator: {
      value: state.coordinator.logged === null ? "-" : state.coordinator.logged.toUpperCase(),
      tone: state.coordinator.logged === null ? "idle" : "on",
      ...(presumed ? { sub: copy.presumedAbort, subTone: "block" as const } : {}),
    },
    "accounts-1": participantValue("accounts-1"),
    "accounts-2": participantValue("accounts-2"),
    writer: {
      value: waitSpan && now >= waitSpan.from ? seconds(elapsed(waitSpan, now)) : "-",
      tone: writerTone ?? (state.writer === "granted" && waitSpan ? "on" : "idle"),
      ...(state.writer === "idle"
        ? {}
        : {
            sub: copy.writerStatus[state.writer],
            ...(state.writer === "timed-out" ? { subTone: "fail" as const } : {}),
          }),
    },
  };

  function participantValue(name: ParticipantName) {
    const span = spanOf(name, "in-doubt");
    const held = elapsed(span, now);
    const status = state.participants[name].status;
    return {
      value: span && now >= span.from ? seconds(held) : "-",
      tone:
        status === "prepared" ? ("block" as const) : held > 0 ? ("on" as const) : ("idle" as const),
      sub: (L.short ? copy.statusShort : copy.status)[status],
      ...(status === "prepared" ? { subTone: "block" as const } : {}),
    };
  }

  const captions: Record<Row, string> = {
    coordinator: copy.decisionLog,
    "accounts-1": copy.inDoubt,
    "accounts-2": copy.inDoubt,
    writer: copy.lockWait,
  };

  return (
    <section aria-label={copy.title} className="grid w-full gap-4 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1000px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Lifelines */}
          {ROWS.map((row) => (
            <Lane
              key={row}
              points={[
                [L.plot.x0, y[row]],
                [L.plot.x1, y[row]],
              ]}
              tone="idle"
              weight={1}
              arrow={false}
            />
          ))}

          {/* Row locks (grey while working, amber while in doubt), the outage and the wait */}
          {drawn.spans.map((span) => {
            if (now < span.from) return null;
            return (
              <Lane
                key={`${span.row}-${span.kind}`}
                points={[
                  [x(span.from), y[span.row]],
                  [x(Math.min(now, span.to)), y[span.row]],
                ]}
                tone={span.kind === "working" ? "idle" : span.tone}
                weight={L.bar}
                arrow={false}
              />
            );
          })}
          {logged && now >= logged.at ? (
            <circle cx={x(logged.at)} cy={y.coordinator} r={4} fill={INK} />
          ) : null}
          {crash && now >= crash.at ? (
            <Packet
              points={[
                [x(crash.at), y.coordinator],
                [x(crash.at), y.coordinator],
              ]}
              t={0}
              tone="fail"
              r={L.packetR + 1}
              mark="x"
            />
          ) : null}

          {/* The writer asks accounts-2 for the row, and gets it or gives up */}
          {drawn.calls.map((call) =>
            now >= call.at ? (
              <Lane
                key={`${call.direction}-${call.at}`}
                points={callPath(call.at, call.direction)}
                tone={call.tone}
                weight={1.4}
                dashed={call.direction === "timeout"}
                arrow={call.direction !== "timeout"}
              />
            ) : null,
          )}

          {/* Messages between the coordinator and the participants */}
          {drawn.messages.map((message) => {
            if (now < message.sentAt) return null;
            const path = messagePath(message);
            const share = travelled(message, now);
            const head = pointAt(path, share);
            return (
              <g key={message.id}>
                <Lane
                  points={[path[0] ?? head, head]}
                  tone={message.tone}
                  weight={1.6}
                  arrow={share >= 1}
                />
                {share < 1 ? (
                  <Packet points={path} t={share} tone={message.tone} r={L.packetR} />
                ) : null}
              </g>
            );
          })}

          {/* Nodes, drawn over the lifelines' start */}
          {ROWS.map((row) => {
            const tone =
              row === "coordinator"
                ? down
                  ? "fail"
                  : undefined
                : row === "writer"
                  ? writerTone
                  : participantTone(row);
            const countdown =
              row === "coordinator" && down && downSpan
                ? 1 - elapsed(downSpan, now) / (downSpan.to - downSpan.from)
                : undefined;
            return (
              <g key={row}>
                <Node
                  x={L.node.x}
                  y={y[row]}
                  w={L.node.w}
                  h={L.node.h}
                  role={row === "coordinator" ? "gate" : row === "writer" ? "client" : "store"}
                  glyph={
                    row === "coordinator" ? "worker" : row === "writer" ? "client" : "database"
                  }
                  label={L.rowLabels ? undefined : rowName(row, copy)}
                  fontSize={L.font}
                  glyphScale={L.glyph}
                  {...(tone ? { tone } : {})}
                  {...(countdown === undefined ? {} : { countdown })}
                />
                {L.rowLabels ? (
                  <Label
                    x={2}
                    y={rowLabelY(L, row)}
                    anchor="start"
                    size={L.text}
                    weight={600}
                    tone="on"
                    mono={isParticipantRow(row)}
                  >
                    {rowName(row, copy)}
                  </Label>
                ) : null}
              </g>
            );
          })}

          {/* While accounts-2 is in doubt it is a row in pg_prepared_xacts */}
          {inDoubtTag && tagSpot?.clear && now >= inDoubtTag.from ? (
            <Label
              x={tagSpot.label[0]}
              y={tagSpot.label[1]}
              anchor={tagSpot.anchor}
              size={L.text - 1}
              weight={500}
              tone={now < inDoubtTag.to ? "block" : "idle"}
              mono
            >
              {copy.preparedRow}
            </Label>
          ) : null}

          {/* Numbered steps, as they happen */}
          {drawn.steps.map((step, index) => {
            const spot = stepSpots[index];
            if (now < step.at || !spot?.badge) return null;
            const tone = stepTone(step);
            const lit = tone !== "idle";
            return (
              <g key={step.n} data-step-kind={step.kind}>
                <StepBadge
                  x={spot.badge[0]}
                  y={spot.badge[1]}
                  n={step.n}
                  tone={tone}
                  r={L.badgeR}
                />
                <Label
                  x={spot.label[0]}
                  y={spot.label[1]}
                  anchor={spot.anchor}
                  size={L.text}
                  weight={lit ? 600 : 500}
                  tone={lit ? tone : "on"}
                  mono={MONO_STEPS.has(step.kind)}
                >
                  {stepName(step, copy, L.short)}
                </Label>
              </g>
            );
          })}

          {/* The values, at the right of the row they measure */}
          {ROWS.map((row) => {
            const value = values[row];
            return (
              <g key={row} data-value={row}>
                <SpacedValue
                  x={L.value.x}
                  y={y[row] + (narrow ? 2 : 4)}
                  anchor={L.value.anchor}
                  size={L.value.sizes[row]}
                  captionSize={L.value.caption}
                  caption={captions[row]}
                  value={value.value}
                  tone={value.tone}
                  {...(value.sub ? { sub: value.sub } : {})}
                  {...(value.subTone ? { subTone: value.subTone } : {})}
                />
              </g>
            );
          })}

          {/* Time axis, with the playhead as a caret */}
          <path
            d={`M${L.plot.x0} ${L.axisY}H${L.plot.x1}`}
            stroke={WIRE}
            strokeWidth={1}
            fill="none"
          />
          {ticks.map((ms) => (
            <g key={ms}>
              <path d={`M${x(ms)} ${L.axisY}v4`} stroke={WIRE} strokeWidth={1} />
              <Label x={x(ms)} y={L.axisY + 5 + L.axisText * 0.75} size={L.axisText} mono>
                {ms >= 1000 ? `${ms / 1000}s` : `${ms}ms`}
              </Label>
            </g>
          ))}
          {drawn.map.gaps.map((gap) => {
            const mid = (x(gap.from) + x(gap.to)) / 2;
            return (
              <path
                key={gap.from}
                d={`M${mid - 6} ${L.axisY + 5}l4 -10M${mid + 2} ${L.axisY + 5}l4 -10`}
                stroke={WIRE}
                strokeWidth={1.2}
              />
            );
          })}
          {finished ? null : (
            <path d={`M${x(now)} ${L.axisY - 1}l-4 -6h8Z`} fill={INK} data-playhead />
          )}
        </Diagram>
      </div>

      <div className="border-t border-slate-300/70 px-2 pt-4 sm:px-4">
        <ControlColumns template="minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1fr)">
          <ControlColumn title={copy.coordinatorTitle} tip={copy.crashTip} restarts>
            <CrashPicker
              copy={copy}
              value={params.crashAt}
              endings={endings}
              onChange={(crashAt) => restart({ crashAt })}
            />
            <fieldset disabled={params.crashAt === "none"} className="min-w-0 disabled:opacity-40">
              <RangeControl
                label={copy.recovery}
                tip={copy.recoveryTip}
                value={params.recoveryMs}
                min={1000}
                max={5000}
                step={500}
                format={seconds}
                onChange={(recoveryMs) => restart({ recoveryMs })}
              />
            </fieldset>
          </ControlColumn>
          <ControlColumn title={copy.participantsTitle} restarts>
            <ChoiceControl<number>
              label={copy.maxPrepared}
              param={CONFIG_NAMES.maxPreparedTransactions}
              tip={copy.maxPreparedTip}
              value={params.maxPreparedTransactions}
              options={[
                { value: 0, label: "0" },
                { value: 100, label: "100" },
              ]}
              onChange={(maxPreparedTransactions) => restart({ maxPreparedTransactions })}
            />
            <ChoiceControl<SimulationParams["voteNo"]>
              label={copy.voteNo}
              tip={copy.voteNoTip}
              value={params.voteNo}
              options={(["none", ...PARTICIPANTS] as const).map((value) => ({
                value,
                label:
                  value === "none" ? copy.voteNoNone : <span className="font-mono">{value}</span>,
              }))}
              onChange={(voteNo) => restart({ voteNo })}
            />
          </ControlColumn>
          <ControlColumn title={copy.writerTitle} restarts>
            <RangeControl
              label={copy.writerAt}
              tip={copy.writerAtTip}
              value={params.writerAtMs}
              min={200}
              max={3000}
              step={100}
              format={seconds}
              onChange={(writerAtMs) => restart({ writerAtMs })}
            />
            <RangeControl
              label={copy.lockTimeout}
              param={CONFIG_NAMES.lockTimeoutMs}
              tip={copy.lockTimeoutTip}
              value={params.lockTimeoutMs}
              min={0}
              max={3000}
              step={250}
              format={(value) => (value === 0 ? copy.forever : `${value}ms`)}
              onChange={(lockTimeoutMs) => restart({ lockTimeoutMs })}
            />
          </ControlColumn>
        </ControlColumns>
      </div>
    </section>
  );
}

/** Extra room between a value and its caption and sub line, so their text boxes don't touch. */
const VALUE_GAP = 3;

/** A ValueLabel whose caption and sub line sit VALUE_GAP further from the value. */
function SpacedValue({
  x,
  y,
  anchor,
  size,
  captionSize,
  caption,
  value,
  tone,
  sub,
  subTone,
}: {
  readonly x: number;
  readonly y: number;
  readonly anchor: Anchor;
  readonly size: number;
  readonly captionSize: number;
  readonly caption: string;
  readonly value: string;
  readonly tone: Tone;
  readonly sub?: string;
  readonly subTone?: Tone;
}) {
  const offset = size * 0.62 + captionSize * 0.7 + VALUE_GAP;
  return (
    <g>
      <Label x={x} y={y - offset} anchor={anchor} size={captionSize}>
        {caption}
      </Label>
      <ValueLabel x={x} y={y} anchor={anchor} size={size} value={value} tone={tone} />
      {sub ? (
        <Label
          x={x}
          y={y + offset}
          anchor={anchor}
          size={captionSize}
          weight={500}
          tone={subTone ?? "idle"}
        >
          {sub}
        </Label>
      ) : null}
    </g>
  );
}

/** Crash points as segments, each with a dot in the tone that run ends in. */
function CrashPicker({
  copy,
  value,
  endings,
  onChange,
}: {
  readonly copy: StageCopy;
  readonly value: CrashPoint;
  readonly endings: Record<CrashPoint, Ending>;
  readonly onChange: (value: CrashPoint) => void;
}) {
  return (
    <Segmented<CrashPoint>
      label={copy.crashAt}
      value={value}
      options={CRASH_POINTS.map((crashAt) => {
        const ending = endings[crashAt];
        return {
          value: crashAt,
          label: (
            <span className="inline-flex items-center gap-1.5" title={copy.endings[ending]}>
              {copy.crashPoints[crashAt]}
              <span
                aria-hidden="true"
                className="inline-block size-1.5 rounded-full"
                style={{ backgroundColor: toneColor(ENDING_TONE[ending]) }}
              />
              <span className="sr-only">{copy.endings[ending]}</span>
            </span>
          ),
        };
      })}
      onChange={onChange}
    />
  );
}
