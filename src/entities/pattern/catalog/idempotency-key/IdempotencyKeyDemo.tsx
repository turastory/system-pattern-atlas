import { useMemo, useRef, useState } from "react";

import { COPY, type StageCopy } from "@/entities/pattern/catalog/idempotency-key/copy";
import {
  CONFIG_NAMES,
  DEFAULT_PARAMS,
  runScenario,
  SCENARIOS,
  stateAt,
  type Outcome,
  type Scenario,
  type SimulationParams,
} from "@/entities/pattern/catalog/idempotency-key/simulation";
import {
  bodyOf,
  chargesOf,
  clientSpans,
  keyOpsOf,
  keyRowSpans,
  messagesOf,
  OUTCOME_TONE,
  stepsOf,
  ticksFor,
  timeMapFor,
  timeoutsOf,
  travelled,
  type Message,
  type Step,
} from "@/entities/pattern/catalog/idempotency-key/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet, StepBadge, ValueLabel } from "@/shared/sim/diagram";
import { pointAt, type Point } from "@/shared/sim/geometry";
import {
  ControlColumn,
  ControlColumns,
  RangeControl,
  Segmented,
  SwitchControl,
} from "@/shared/sim/panel";
import { MUTED, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** Time the stage keeps showing the end of a run before the clock stops. */
const END_PAUSE_MS = 800;
/** A lost response is drawn dropping at this share of the way back. */
const LOST_AT = 0.55;
/** Badges sit this share of the way along their message, from the sender. */
const BADGE_AT = 0.32;

type Row = "client" | "server" | "store";

/** Positions for one diagram size. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly text: number;
  readonly glyph: number;
  readonly node: { readonly x: number; readonly w: number; readonly h: number };
  /** Row names drawn beside the row instead of inside the node. */
  readonly rowLabels: boolean;
  readonly rows: Record<Row, number>;
  readonly plot: { readonly x0: number; readonly x1: number };
  readonly axisY: number;
  readonly badgeR: number;
  readonly packetR: number;
  readonly bar: number;
  readonly value: {
    readonly x: number;
    readonly anchor: "middle" | "end";
    readonly size: number;
    readonly caption: number;
  };
}

/** Wide stage: client, server and key store as rows; values at the right of each row. */
function wideLayout(): Layout {
  return {
    width: 1000,
    height: 330,
    font: 14,
    text: 13,
    glyph: 1,
    node: { x: 76, w: 140, h: 58 },
    rowLabels: false,
    rows: { client: 58, server: 164, store: 270 },
    plot: { x0: 218, x1: 790 },
    axisY: 304,
    badgeR: 11,
    packetR: 6,
    bar: 5,
    value: { x: 895, anchor: "middle", size: 40, caption: 13 },
  };
}

/** Narrow stage: small glyph nodes with the row names above them, values right-aligned. */
function narrowLayout(): Layout {
  return {
    width: 400,
    height: 356,
    font: 11,
    text: 11,
    glyph: 0.7,
    node: { x: 24, w: 40, h: 34 },
    rowLabels: true,
    rows: { client: 70, server: 182, store: 294 },
    // The plot starts right of the row names, so the first request and claim don't cross them.
    plot: { x0: 104, x1: 298 },
    axisY: 328,
    badgeR: 8,
    packetR: 4.5,
    bar: 4,
    value: { x: 396, anchor: "end", size: 24, caption: 11 },
  };
}

/** Rough width of a stage label, enough to keep it clear of nearby lines. */
function textWidth(text: string, size: number): number {
  let width = 0;
  for (const char of text)
    width += /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/u.test(char) ? size : size * 0.62;
  return width;
}

const STATUS_TONE: Record<Tone, StageStatus["tone"]> = {
  idle: "ok",
  on: "ok",
  fail: "fail",
  block: "block",
  probe: "probe",
};

export function IdempotencyKeyDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);
  const [now, setNow] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const trace = useMemo(() => runScenario(params), [params]);
  const outcomes = useMemo(
    () =>
      Object.fromEntries(
        SCENARIOS.map((scenario) => [scenario, runScenario({ ...params, scenario }).outcome]),
      ) as Record<Scenario, Outcome>,
    [params],
  );
  const drawn = useMemo(
    () => ({
      map: timeMapFor(trace),
      messages: messagesOf(trace),
      charges: chargesOf(trace),
      keyOps: keyOpsOf(trace),
      keyRows: keyRowSpans(trace, params.retentionMs),
      waits: clientSpans(trace),
      timeouts: timeoutsOf(trace),
      steps: stepsOf(trace),
    }),
    [trace, params.retentionMs],
  );
  const endAt = trace.endsAt + END_PAUSE_MS;
  const { state } = stateAt(trace, now);
  const finished = now >= trace.endsAt;
  const outcomeTone = OUTCOME_TONE[trace.outcome];

  const status: StageStatus | null = finished
    ? { text: copy.outcomes[trace.outcome], tone: STATUS_TONE[outcomeTone] }
    : null;

  // The model is a fixed schedule queried at any time, so the clock moves continuously.
  useStageClock((ms) => setNow((current) => Math.min(current + ms, endAt)), now, status);

  const restart = (change: Partial<SimulationParams>) => {
    setParams((current) => ({ ...current, ...change }));
    setNow(0);
  };

  const L = narrow ? narrowLayout() : wideLayout();
  const { map } = drawn;
  const x = (ms: number) => L.plot.x0 + (L.plot.x1 - L.plot.x0) * map.share(ms);
  const y = L.rows;
  const keyed = params.idempotencyKey;

  const messagePath = (message: Message): readonly Point[] =>
    message.direction === "request"
      ? [
          [x(message.sentAt), y.client],
          [x(message.arrivesAt), y.server],
        ]
      : [
          [x(message.sentAt), y.server],
          [x(message.arrivesAt), y.client],
        ];

  const stepName = (step: Step): string => {
    if (step.keyOp) return copy.keyOps[step.keyOp.kind];
    // The narrow stage has no room left of the charge badge; the dot and the count carry it.
    if (step.kind === "charge") return narrow ? "" : copy.charge;
    const message = step.message;
    if (!message) return "";
    if (message.direction === "request") {
      return params.scenario === "changed-payload"
        ? `POST ${bodyOf(params.scenario, message.attempt)}`
        : "POST";
    }
    if (message.lost) return `${message.status} ${copy.lost}`;
    if (message.ignored) return `${message.status} ${copy.ignored}`;
    return String(message.status);
  };

  type Spot = { badge: Point; label: Point; anchor: "start" | "end" };
  const gap = L.badgeR + 5;
  /** Labels are kept 3 units clear of any line they would otherwise touch. */
  const clear = (lines: readonly number[], from: number, to: number) =>
    !lines.some((line) => line >= from - 3 && line <= to + 3);
  const requestEnds = drawn.messages
    .filter((message) => message.direction === "request")
    .map((message) => x(message.arrivesAt));

  /**
   * Key-store steps sit between the server and store rows. Each name goes right of its badge,
   * else left, on the middle line or one line lower, wherever it clears the other key-store
   * arrows and the names already placed.
   */
  const keySpots = new Map<number, Spot>();
  const placed: { level: number; from: number; to: number }[] = [];
  for (const step of drawn.steps) {
    if (!step.keyOp) continue;
    const bx = x(step.at);
    const width = textWidth(stepName(step), L.text);
    const others = drawn.keyOps.filter((op) => op.at !== step.at).map((op) => x(op.at));
    const options = [0, 1].flatMap((level) =>
      (["start", "end"] as const).map((anchor) => ({
        level,
        anchor,
        from: anchor === "start" ? bx + gap : bx - gap - width,
        to: anchor === "start" ? bx + gap + width : bx - gap,
      })),
    );
    const fits = (option: (typeof options)[number]) =>
      clear(others, option.from, option.to) &&
      !placed.some(
        (other) =>
          other.level === option.level && option.from < other.to + 4 && option.to > other.from - 4,
      );
    const choice = options.find(fits) ?? options[0];
    if (!choice) continue;
    placed.push(choice);
    const by = (y.server + y.store) / 2 + choice.level * (2 * L.badgeR + 6);
    keySpots.set(step.n, {
      badge: [bx, by],
      label: [choice.anchor === "start" ? bx + gap : bx - gap, by],
      anchor: choice.anchor,
    });
  }

  const stepSpot = (step: Step): Spot => {
    if (step.message) {
      const [bx, by] = pointAt(messagePath(step.message), BADGE_AT);
      // Request names go left of the badge unless they would run into the nodes.
      const width = textWidth(stepName(step), L.text);
      const left = step.kind === "request" && bx - gap - width > L.node.x + L.node.w / 2 + 4;
      return left
        ? { badge: [bx, by], label: [bx - gap, by], anchor: "end" }
        : { badge: [bx, by], label: [bx + gap, by], anchor: "start" };
    }
    const keySpot = keySpots.get(step.n);
    if (keySpot) return keySpot;
    // A charge: badge and name above the server row, left of the charge, unless the name would
    // touch the request that arrived just before; then below the row, right of the store arrow.
    const at = x(step.at);
    const width = textWidth(stepName(step), L.text);
    const above = at - L.badgeR - 4;
    if (clear(requestEnds, above - gap - width, above + L.badgeR)) {
      const by = y.server - L.badgeR - 10;
      return { badge: [above, by], label: [above - gap, by], anchor: "end" };
    }
    const below = at + L.badgeR + 6;
    const by = y.server + L.badgeR + 8;
    return { badge: [below, by], label: [below + gap, by], anchor: "start" };
  };

  /** A step is lit while its message travels or right after it happens; state tones stay. */
  const stepTone = (step: Step): Tone => {
    const until = step.message ? step.message.arrivesAt : step.at + 250;
    if (now <= until) return step.tone;
    return step.tone === "on" || step.tone === "idle" ? "idle" : step.tone;
  };

  const lastStatus = state.lastStatus;
  const responseTone: Tone =
    state.client === "gave-up"
      ? "fail"
      : lastStatus === null
        ? "idle"
        : lastStatus >= 400
          ? "block"
          : "on";
  const keyTone: Tone =
    state.keyRow === "locked" ? "block" : state.keyRow === "stored" ? "on" : "idle";
  const playX = x(Math.min(now, map.endMs));
  const nodeLabel: Record<Row, string> = {
    client: copy.client,
    server: copy.server,
    store: copy.store,
  };
  const valueY = (row: Row) => y[row] + (narrow ? 2 : 4);

  return (
    <section aria-label={copy.title} className="grid w-full gap-4 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1000px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Lifelines */}
          {(Object.keys(y) as Row[]).map((row) => (
            <g key={row} opacity={row === "store" && !keyed ? 0.35 : 1}>
              <Lane
                points={[
                  [L.plot.x0, y[row]],
                  [L.plot.x1, y[row]],
                ]}
                tone="idle"
                weight={1}
                arrow={false}
              />
            </g>
          ))}

          {/* Time axis, with a break where a long idle stretch is drawn short */}
          <path
            d={`M${L.plot.x0} ${L.axisY}H${L.plot.x1}`}
            stroke={WIRE}
            strokeWidth={1}
            fill="none"
          />
          {ticksFor(map).map((ms) => (
            <g key={ms}>
              <path d={`M${x(ms)} ${L.axisY}v4`} stroke={WIRE} strokeWidth={1} />
              <Label x={x(ms)} y={L.axisY + 13} size={L.text - 2} mono>
                {ms >= 1000 ? `${ms / 1000}s` : `${ms}ms`}
              </Label>
            </g>
          ))}
          {map.gaps.map((gap) => {
            const mid = (x(gap.from) + x(gap.to)) / 2;
            return (
              <g key={gap.from}>
                <path
                  d={`M${mid - 6} ${L.axisY + 5}l4 -10M${mid + 2} ${L.axisY + 5}l4 -10`}
                  stroke={WIRE}
                  strokeWidth={1.2}
                />
              </g>
            );
          })}

          {/* Client: waiting on an attempt (solid), waiting to retry (dashed), timeouts */}
          {drawn.waits.map((span) => {
            if (now < span.from) return null;
            const offline = span.to - span.from > 1500 && span.kind === "backoff";
            const end = Math.min(now, span.to);
            return (
              <g key={`${span.kind}-${span.from}`}>
                <Lane
                  points={[
                    [x(span.from), y.client],
                    [x(end), y.client],
                  ]}
                  tone={span.kind === "wait" ? "on" : "idle"}
                  weight={span.kind === "wait" ? L.bar - 2 : 1.6}
                  dashed={span.kind === "backoff"}
                  arrow={false}
                />
                {offline ? (
                  <Label x={(x(span.from) + x(span.to)) / 2} y={y.client + 14} size={L.text - 1}>
                    {copy.offline}
                  </Label>
                ) : null}
              </g>
            );
          })}
          {drawn.timeouts.map((event) =>
            now >= event.at ? (
              <g key={`timeout-${event.attempt}`}>
                <path
                  d={`M${x(event.at)} ${y.client - 8}v16`}
                  stroke={toneColor("on")}
                  strokeWidth={1.6}
                />
                <Label x={x(event.at)} y={y.client - 16} size={L.text - 2} mono>
                  {event.kind === "give-up" ? copy.gaveUp : copy.timeout}
                </Label>
              </g>
            ) : null,
          )}

          {/* Server: processing up to each charge */}
          {drawn.charges.map((charge) =>
            now >= charge.from ? (
              <Lane
                key={`work-${charge.attempt}`}
                points={[
                  [x(charge.from), y.server],
                  [x(Math.min(now, charge.at)), y.server],
                ]}
                tone={now >= charge.at ? charge.tone : "on"}
                weight={L.bar}
                arrow={false}
              />
            ) : null,
          )}

          {/* Key store: the row's lives, locked then stored, until it expires */}
          {keyed ? (
            drawn.keyRows.map((span) => {
              if (now < span.from) return null;
              const lockedTo = Math.min(now, span.storedAt ?? map.endMs, span.expiresAt);
              const storedTo = Math.min(now, span.expiresAt, map.endMs);
              const expiryShown = span.expiresAt <= map.endMs;
              return (
                <g key={`row-${span.from}`}>
                  <Lane
                    points={[
                      [x(span.from), y.store],
                      [x(lockedTo), y.store],
                    ]}
                    tone="block"
                    weight={L.bar}
                    arrow={false}
                  />
                  {span.storedAt !== null && now >= span.storedAt ? (
                    <Lane
                      points={[
                        [x(span.storedAt), y.store],
                        [x(storedTo), y.store],
                      ]}
                      tone="on"
                      weight={L.bar - 1}
                      arrow={false}
                    />
                  ) : null}
                  {expiryShown ? (
                    <g opacity={now >= span.expiresAt ? 1 : 0.45}>
                      <path
                        d={`M${x(span.expiresAt)} ${y.store - 10}v20`}
                        stroke={toneColor("on")}
                        strokeWidth={1.4}
                        strokeDasharray="3 3"
                      />
                      <Label x={x(span.expiresAt)} y={y.store + 17} size={L.text - 2} mono>
                        {`${CONFIG_NAMES.retentionMs} ${copy.retention}`}
                      </Label>
                    </g>
                  ) : null}
                </g>
              );
            })
          ) : (
            <Label x={(L.plot.x0 + L.plot.x1) / 2} y={y.store - 12} size={L.text} tone="idle">
              {copy.noKey}
            </Label>
          )}

          {/* Server and key store talking: writes go down, lookups come back up */}
          {drawn.keyOps.map((op) => {
            if (now < op.at) return null;
            const from: Point = op.write ? [x(op.at), y.server + 6] : [x(op.at), y.store - 6];
            const to: Point = op.write ? [x(op.at), y.store - 8] : [x(op.at), y.server + 8];
            return (
              <Lane
                key={`${op.kind}-${op.attempt}-${op.at}`}
                points={[from, to]}
                tone={op.tone}
                weight={1.4}
              />
            );
          })}

          {/* Requests and responses */}
          {drawn.messages.map((message) => {
            if (now < message.sentAt) return null;
            const path = messagePath(message);
            const share = travelled(message, now);
            const reach = message.lost ? Math.min(share, LOST_AT) : share;
            const head = pointAt(path, reach);
            const arrived = share >= 1 && !message.lost;
            return (
              <g key={message.id}>
                <Lane
                  points={[path[0] ?? head, head]}
                  tone={message.tone}
                  weight={1.6}
                  dashed={message.lost || message.ignored}
                  arrow={arrived}
                />
                {message.lost && share >= LOST_AT ? (
                  <Packet points={path} t={LOST_AT} tone="fail" r={L.packetR + 1} mark="x" />
                ) : share < 1 ? (
                  <Packet points={path} t={share} tone={message.tone} r={L.packetR} />
                ) : null}
              </g>
            );
          })}

          {/* Charges on the card */}
          {drawn.charges.map((charge) =>
            now >= charge.at ? (
              <circle
                key={`charge-${charge.attempt}`}
                cx={x(charge.at)}
                cy={y.server}
                r={L.packetR + 1}
                fill={toneColor(charge.tone)}
              />
            ) : null,
          )}

          {/* Playhead: a caret on the time axis, so it never runs through the labels above */}
          {finished ? null : (
            <path
              d={`M${playX - 4} ${L.axisY - 6}L${playX + 4} ${L.axisY - 6}L${playX} ${L.axisY}Z`}
              fill={MUTED}
            />
          )}

          {/* Nodes, drawn over the lifelines' start */}
          {(Object.keys(y) as Row[]).map((row) => (
            <g key={row} opacity={row === "store" && !keyed ? 0.45 : 1}>
              <Node
                x={L.node.x}
                y={y[row]}
                w={L.node.w}
                h={L.node.h}
                role={row === "client" ? "client" : row === "server" ? "service" : "store"}
                glyph={row === "client" ? "client" : row === "server" ? "service" : "database"}
                label={L.rowLabels ? undefined : nodeLabel[row]}
                fontSize={row === "store" ? L.font - 1 : L.font}
                glyphScale={L.glyph}
              />
              {L.rowLabels ? (
                <Label
                  x={2}
                  y={y[row] - L.node.h / 2 - 10}
                  anchor="start"
                  size={L.text - 1}
                  weight={600}
                  tone="on"
                  mono={row === "store"}
                >
                  {nodeLabel[row]}
                </Label>
              ) : null}
            </g>
          ))}

          {/* Numbered steps, as they happen */}
          {drawn.steps.map((step) => {
            if (now < step.at) return null;
            const spot = stepSpot(step);
            const tone = stepTone(step);
            const lit = tone !== "idle";
            return (
              <g key={step.n}>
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
                  tone={lit ? tone : step.tone === "idle" ? "idle" : "on"}
                  mono={step.kind !== "key" && step.kind !== "charge"}
                >
                  {stepName(step)}
                </Label>
              </g>
            );
          })}

          {/* The values, at the right of the row they measure */}
          <ValueLabel
            x={L.value.x}
            y={valueY("client")}
            anchor={L.value.anchor}
            size={L.value.size}
            captionSize={L.value.caption}
            caption={copy.response}
            value={state.client === "gave-up" ? copy.gaveUp : (lastStatus ?? "-")}
            tone={responseTone}
            sub={state.lastReplayed ? (narrow ? copy.replayedShort : copy.replayedSub) : undefined}
          />
          <g data-outcome={finished ? trace.outcome : "running"}>
            {finished ? <title>{copy.outcomeTip[trace.outcome]}</title> : null}
            <ValueLabel
              x={L.value.x}
              y={valueY("server")}
              anchor={L.value.anchor}
              size={L.value.size + 8}
              captionSize={L.value.caption}
              caption={copy.charges}
              value={state.charges}
              tone={state.charges > 1 ? "fail" : state.charges === 1 ? "on" : "idle"}
            />
          </g>
          <ValueLabel
            x={L.value.x}
            y={valueY("store")}
            anchor={L.value.anchor}
            size={L.value.size - 8}
            captionSize={L.value.caption}
            caption={copy.keyRow}
            value={keyed ? copy.keyRows[state.keyRow] : "-"}
            tone={keyed ? keyTone : "idle"}
          />
        </Diagram>
      </div>

      <div className="border-t border-slate-300/70 px-2 pt-4 sm:px-4">
        <ControlColumns template="minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.2fr)">
          <ControlColumn title={copy.clientTitle} restarts>
            <SwitchControl
              label={copy.key}
              spec={copy.keySpec}
              tip={copy.keyTip}
              checked={keyed}
              onChange={(idempotencyKey) => restart({ idempotencyKey })}
            />
            <RangeControl
              label={copy.timeoutLabel}
              param={CONFIG_NAMES.clientTimeoutMs}
              tip={copy.timeoutTip}
              value={params.clientTimeoutMs}
              min={600}
              max={2000}
              step={100}
              format={(value) => `${value}ms`}
              onChange={(clientTimeoutMs) => restart({ clientTimeoutMs })}
            />
            <RangeControl
              label={copy.retryDelay}
              param={CONFIG_NAMES.retryDelayMs}
              value={params.retryDelayMs}
              min={100}
              max={1500}
              step={100}
              format={(value) => `${value}ms`}
              onChange={(retryDelayMs) => restart({ retryDelayMs })}
            />
          </ControlColumn>
          <ControlColumn title={copy.serverTitle} restarts>
            <RangeControl
              label={copy.processing}
              param={CONFIG_NAMES.processingMs}
              tip={copy.processingTip}
              value={params.processingMs}
              min={100}
              max={800}
              step={50}
              format={(value) => `${value}ms`}
              onChange={(processingMs) => restart({ processingMs })}
            />
            <fieldset disabled={!keyed} className="min-w-0 disabled:opacity-40">
              <RangeControl
                label={copy.retentionLabel}
                param={CONFIG_NAMES.retentionMs}
                tip={copy.retentionTip}
                value={params.retentionMs}
                min={1000}
                max={8000}
                step={500}
                format={(value) => `${value / 1000}s`}
                onChange={(retentionMs) => restart({ retentionMs })}
              />
            </fieldset>
          </ControlColumn>
          <ControlColumn title={copy.scenarioTitle} tip={copy.scenarioTip} restarts>
            <ScenarioPicker
              copy={copy}
              value={params.scenario}
              outcomes={outcomes}
              onChange={(scenario) => restart({ scenario })}
            />
            <span className="min-w-0 truncate text-[12px] leading-tight text-slate-500">
              {copy.scenarioDetail[params.scenario]}
            </span>
          </ControlColumn>
        </ControlColumns>
      </div>
    </section>
  );
}

/** Scenarios as segments, each with a dot in its outcome's tone. */
function ScenarioPicker({
  copy,
  value,
  outcomes,
  onChange,
}: {
  readonly copy: StageCopy;
  readonly value: Scenario;
  readonly outcomes: Record<Scenario, Outcome>;
  readonly onChange: (value: Scenario) => void;
}) {
  return (
    <Segmented<Scenario>
      label={copy.scenarioTitle}
      value={value}
      options={SCENARIOS.map((scenario) => {
        const outcome = outcomes[scenario];
        return {
          value: scenario,
          label: (
            <span className="inline-flex items-center gap-1.5" title={copy.outcomes[outcome]}>
              {copy.scenarios[scenario]}
              <span
                aria-hidden="true"
                className="inline-block size-1.5 rounded-full"
                style={{ backgroundColor: toneColor(OUTCOME_TONE[outcome]) }}
              />
              <span className="sr-only">{copy.outcomes[outcome]}</span>
            </span>
          ),
        };
      })}
      onChange={onChange}
    />
  );
}
