import { useMemo, useRef, useState } from "react";

import { COPY, type StageCopy } from "@/entities/pattern/catalog/dual-write/copy";
import {
  FAULTS,
  MODES,
  outcomeTable,
  PRICES,
  runScenario,
  stateAt,
  WRITE_ORDERS,
  type Fault,
  type Mode,
  type SimulationParams,
  type Writer,
  type WriteOrder,
} from "@/entities/pattern/catalog/dual-write/simulation";
import {
  disagree,
  hopsFor,
  hopTones,
  landedTones,
  missedHops,
  OUTCOME_TONE,
  packetsFor,
  stepOrder,
  topicCells,
  type Hop,
} from "@/entities/pattern/catalog/dual-write/stage";
import { useLocale } from "@/shared/i18n/locale";
import {
  Cells,
  Diagram,
  Label,
  Lane,
  Node,
  Packet,
  StepBadge,
  ValueLabel,
} from "@/shared/sim/diagram";
import { pointAt, type Point } from "@/shared/sim/geometry";
import { ChoiceControl, ControlColumn, ControlColumns, Segmented } from "@/shared/sim/panel";
import { toneColor, type Tone } from "@/shared/sim/palette";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** Time the stage keeps showing the end of a run before the clock stops. */
const END_PAUSE_MS = 800;
const DEFAULT_PARAMS: SimulationParams = {
  mode: "dual-write",
  writeOrder: "db-first",
  fault: "reorder",
};
const WRITERS: readonly Writer[] = ["A", "B"];

interface Anchor {
  readonly at: Point;
  readonly anchor: "start" | "middle" | "end";
}

interface Box {
  readonly at: Point;
  readonly w: number;
  readonly h: number;
}

/** Positions for one diagram size. */
/** A packet's price hides this close to a lane end or to its step badge. */
const PRICE_CLEARANCE = 14;

interface Layout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly glyph: number;
  readonly writers: Record<Writer, Box>;
  /** Where each writer's new price is written. */
  readonly writerPrice: Record<Writer, Anchor>;
  readonly db: Box;
  readonly index: Box;
  readonly connector: Box;
  readonly lanes: Record<Hop, readonly Point[]>;
  readonly badgeR: number;
  readonly packetR: number;
  readonly text: number;
  readonly steps: Record<Hop, { readonly badge: Point; readonly label: Anchor }>;
  readonly values: { readonly db: Point; readonly index: Point; readonly size: number };
  readonly compare: { readonly at: Point; readonly size: number };
  readonly versionNote: Anchor;
  readonly outcome: {
    readonly at: Point;
    readonly size: number;
    readonly anchor: Anchor["anchor"];
  };
}

/**
 * Wide stage: the two requests on the left, each writing to both stores on the right, so the
 * four writes cross. The CDC path runs down between the DB and the index; the values sit to
 * the right of the store they measure.
 */
function wideLayout(): Layout {
  return {
    width: 1000,
    height: 340,
    font: 14,
    glyph: 1.05,
    writers: {
      A: { at: [110, 70], w: 140, h: 70 },
      B: { at: [110, 270], w: 140, h: 70 },
    },
    writerPrice: {
      A: { at: [110, 122], anchor: "middle" },
      B: { at: [110, 218], anchor: "middle" },
    },
    db: { at: [520, 70], w: 150, h: 70 },
    index: { at: [520, 270], w: 150, h: 70 },
    connector: { at: [520, 170], w: 150, h: 52 },
    lanes: {
      "A-db": [
        [180, 62],
        [445, 62],
      ],
      "A-index": [
        [180, 88],
        [445, 252],
      ],
      "B-db": [
        [180, 252],
        [445, 88],
      ],
      "B-index": [
        [180, 278],
        [445, 278],
      ],
      log: [
        [520, 105],
        [520, 144],
      ],
      sink: [
        [520, 196],
        [520, 235],
      ],
    },
    badgeR: 12,
    packetR: 7,
    text: 13,
    steps: {
      "A-db": { badge: [250, 62], label: { at: [250, 40], anchor: "middle" } },
      "A-index": { badge: [360, 199], label: { at: [376, 190], anchor: "start" } },
      "B-db": { badge: [238, 216], label: { at: [222, 208], anchor: "end" } },
      "B-index": { badge: [250, 278], label: { at: [250, 301], anchor: "middle" } },
      log: { badge: [520, 124], label: { at: [538, 124], anchor: "start" } },
      sink: { badge: [520, 215], label: { at: [538, 215], anchor: "start" } },
    },
    values: { db: [760, 78], index: [760, 278], size: 40 },
    compare: { at: [760, 176], size: 34 },
    versionNote: { at: [520, 324], anchor: "middle" },
    outcome: { at: [990, 178], size: 22, anchor: "end" },
  };
}

/** Narrow stage: the same picture in a tall box, values in a column on the right. */
function narrowLayout(): Layout {
  return {
    width: 400,
    height: 420,
    font: 13,
    glyph: 0.85,
    writers: {
      A: { at: [70, 50], w: 112, h: 58 },
      B: { at: [70, 290], w: 112, h: 58 },
    },
    writerPrice: {
      A: { at: [70, 96], anchor: "middle" },
      B: { at: [70, 246], anchor: "middle" },
    },
    db: { at: [262, 50], w: 112, h: 58 },
    index: { at: [262, 290], w: 112, h: 58 },
    connector: { at: [262, 170], w: 112, h: 50 },
    lanes: {
      "A-db": [
        [126, 42],
        [206, 42],
      ],
      "A-index": [
        [126, 64],
        [206, 276],
      ],
      "B-db": [
        [126, 276],
        [206, 64],
      ],
      "B-index": [
        [126, 298],
        [206, 298],
      ],
      log: [
        [262, 79],
        [262, 145],
      ],
      sink: [
        [262, 195],
        [262, 261],
      ],
    },
    badgeR: 10,
    packetR: 6,
    text: 12,
    steps: {
      "A-db": { badge: [158, 42], label: { at: [158, 20], anchor: "middle" } },
      "A-index": { badge: [181, 210], label: { at: [196, 214], anchor: "start" } },
      "B-db": { badge: [141, 236], label: { at: [126, 212], anchor: "end" } },
      "B-index": { badge: [158, 298], label: { at: [158, 321], anchor: "middle" } },
      log: { badge: [262, 112], label: { at: [276, 112], anchor: "start" } },
      sink: { badge: [262, 228], label: { at: [276, 228], anchor: "start" } },
    },
    values: { db: [358, 58], index: [358, 298], size: 26 },
    compare: { at: [358, 176], size: 26 },
    versionNote: { at: [262, 342], anchor: "middle" },
    outcome: { at: [200, 396], size: 20, anchor: "middle" },
  };
}

const STATUS_TONE: Record<Tone, StageStatus["tone"]> = {
  idle: "ok",
  on: "ok",
  fail: "fail",
  block: "block",
  probe: "probe",
};

export function DualWriteDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [now, setNow] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const trace = useMemo(() => runScenario(params), [params]);
  const table = useMemo(() => outcomeTable(params.mode), [params.mode]);
  const endAt = trace.endsAt + END_PAUSE_MS;
  const { state } = stateAt(trace, now);
  const finished = now >= trace.endsAt;
  const apart = disagree(state);
  const outcomeTone = OUTCOME_TONE[trace.outcome];

  const downWriter = state.down[0];
  const status: StageStatus | null = finished
    ? { text: copy.outcomes[trace.outcome], tone: STATUS_TONE[outcomeTone] }
    : downWriter
      ? { text: copy.down(downWriter), tone: "fail" }
      : null;

  // The model is a fixed schedule queried at any time, so the clock moves continuously.
  useStageClock((ms) => setNow((current) => Math.min(current + ms, endAt)), now, status);

  const restart = (change: Partial<SimulationParams>) => {
    setParams((current) => ({ ...current, ...change }));
    setNow(0);
  };

  const L = narrow ? narrowLayout() : wideLayout();
  const cdc = params.mode === "cdc";
  const used = new Set(hopsFor(params.mode));
  const order = stepOrder(params.mode, params.writeOrder);
  const packets = packetsFor(trace, now);
  const laneTones = hopTones(packets);
  const landed = landedTones(trace, now);
  const missed = new Set(missedHops(trace, state, order));
  const endTone: Tone = finished && apart ? "fail" : "on";

  const stepTone = (hop: Hop): Tone => {
    if (missed.has(hop)) return "fail";
    const running = laneTones[hop];
    if (running) return running;
    const last = landed[hop];
    return last && last !== "on" ? last : "idle";
  };
  const stepName = (hop: Hop): string => {
    if (missed.has(hop)) return `${copy.steps[hop]} ${copy.never}`;
    const last = landed[hop];
    if (last === "fail") return copy.rollback;
    if (last === "block" && laneTones[hop] === undefined)
      return `${copy.steps[hop]} ${copy.conflict}`;
    return copy.steps[hop];
  };

  return (
    <section aria-label={copy.title} className="grid w-full gap-4 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1000px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Wires; the ones this mode doesn't use are faded */}
          {(Object.keys(L.lanes) as Hop[]).map((hop) => (
            <g key={hop} opacity={used.has(hop) ? 1 : 0.22}>
              <Lane
                points={L.lanes[hop]}
                tone={missed.has(hop) ? "fail" : (laneTones[hop] ?? "idle")}
                dashed={missed.has(hop)}
                weight={1.8}
              />
            </g>
          ))}

          {/* The two requests */}
          {WRITERS.map((writer) => {
            const box = L.writers[writer];
            const price = L.writerPrice[writer];
            const down = state.down.includes(writer);
            return (
              <g key={writer}>
                <Node
                  x={box.at[0]}
                  y={box.at[1]}
                  w={box.w}
                  h={box.h}
                  role="service"
                  glyph="service"
                  label={copy.writer(writer)}
                  tone={down ? "fail" : undefined}
                  fontSize={L.font}
                  glyphScale={L.glyph}
                />
                <Label
                  x={price.at[0]}
                  y={price.at[1]}
                  anchor={price.anchor}
                  size={L.text}
                  weight={500}
                  tone={down ? "fail" : "on"}
                  mono
                >
                  {`price = ${PRICES[writer]}`}
                </Label>
              </g>
            );
          })}

          {/* Stores and the CDC connector (faded unless the index is fed from the log) */}
          <Node
            x={L.db.at[0]}
            y={L.db.at[1]}
            w={L.db.w}
            h={L.db.h}
            role="store"
            glyph="database"
            label={copy.db}
            fontSize={L.font}
            glyphScale={L.glyph}
          />
          <Node
            x={L.index.at[0]}
            y={L.index.at[1]}
            w={L.index.w}
            h={L.index.h}
            role="cache"
            glyph="database"
            label={copy.index}
            tone={endTone === "fail" ? "fail" : undefined}
            fontSize={L.font}
            glyphScale={L.glyph}
          />
          <g opacity={cdc ? 1 : 0.25}>
            <Node
              x={L.connector.at[0]}
              y={L.connector.at[1]}
              w={L.connector.w}
              h={L.connector.h}
              role="queue"
              label={copy.connector}
              fontSize={L.font - 1}
            >
              <Cells
                x={L.connector.at[0] - L.connector.w / 2 + 14}
                y={L.connector.at[1] - L.connector.h / 2 + 9}
                w={L.connector.w - 28}
                h={narrow ? 10 : 12}
                slots={3}
                gap={3}
                tones={cdc ? topicCells(state) : []}
              />
            </Node>
          </g>

          {/* Requests in flight, with the price each carries */}
          {packets.map((packet) => {
            const lane = L.lanes[packet.hop];
            const [x, y] = pointAt(lane, packet.t);
            // The price shows while the packet is clear of the nodes and of its step badge.
            const [first, last] = [lane[0]!, lane.at(-1)!];
            const [bx, by] = L.steps[packet.hop].badge;
            const labelY = y - L.packetR - 8;
            const halfW = String(packet.price).length * L.text * 0.31 + 2;
            const halfH = L.text * 0.6 + 2;
            const nearBadge =
              Math.hypot(
                Math.max(0, Math.abs(x - bx) - halfW),
                Math.max(0, Math.abs(labelY - by) - halfH),
              ) <
              L.badgeR + 2;
            const clear =
              !nearBadge &&
              Math.min(
                Math.hypot(x - first[0], y - first[1]),
                Math.hypot(x - last[0], y - last[1]),
              ) >= PRICE_CLEARANCE;
            return (
              <g key={packet.id}>
                <Packet points={lane} t={packet.t} tone={packet.tone} r={L.packetR} />
                {clear ? (
                  <Label x={x} y={labelY} size={L.text - 1} weight={600} tone={packet.tone} mono>
                    {packet.price}
                  </Label>
                ) : null}
              </g>
            );
          })}

          {/* Numbered steps in the order they are sent */}
          {order.map((hop, index) => {
            const spot = L.steps[hop];
            const tone = stepTone(hop);
            const lit = tone !== "idle";
            return (
              <g key={hop}>
                <StepBadge
                  x={spot.badge[0]}
                  y={spot.badge[1]}
                  n={index + 1}
                  tone={tone}
                  r={L.badgeR}
                />
                <Label
                  x={spot.label.at[0]}
                  y={spot.label.at[1]}
                  anchor={spot.label.anchor}
                  size={L.text}
                  weight={lit ? 600 : 500}
                  tone={lit ? tone : "idle"}
                  mono={hop !== "log"}
                >
                  {stepName(hop)}
                </Label>
              </g>
            );
          })}

          {/* The two prices, next to the store that holds them */}
          <ValueLabel
            x={L.values.db[0]}
            y={L.values.db[1]}
            size={L.values.size}
            captionSize={L.text}
            caption={copy.price}
            value={state.db.price}
            sub={copy.version(state.db.version)}
          />
          <ValueLabel
            x={L.values.index[0]}
            y={L.values.index[1]}
            size={L.values.size}
            captionSize={L.text}
            caption={copy.price}
            value={state.index.price}
            tone={endTone}
            sub={copy.version(state.index.version)}
          />
          <Label
            x={L.compare.at[0]}
            y={L.compare.at[1]}
            size={L.compare.size}
            weight={600}
            tone={apart ? (finished ? "fail" : "idle") : "on"}
            mono
          >
            {apart ? "≠" : "="}
          </Label>
          {params.mode === "dual-write" ? null : (
            <Label
              x={L.versionNote.at[0]}
              y={L.versionNote.at[1]}
              anchor={L.versionNote.anchor}
              size={L.text - 1}
              mono
            >
              version_type=external
            </Label>
          )}

          {/* Outcome once the run has ended */}
          <g data-outcome={finished ? trace.outcome : "running"}>
            {finished ? <title>{copy.outcomeTip[trace.outcome]}</title> : null}
            <ValueLabel
              x={L.outcome.at[0]}
              y={L.outcome.at[1]}
              size={L.outcome.size}
              captionSize={L.text}
              anchor={L.outcome.anchor}
              caption={copy.outcome}
              value={finished ? copy.outcomes[trace.outcome] : "-"}
              tone={finished ? outcomeTone : "idle"}
            />
          </g>
        </Diagram>
      </div>

      <div className="border-t border-slate-300/70 px-2 pt-4 sm:px-4">
        <ControlColumns template="minmax(0, 1.1fr) minmax(0, 0.8fr) minmax(0, 1.3fr)">
          <ControlColumn title={copy.modeTitle} tip={copy.modeTip} restarts>
            <ChoiceControl<Mode>
              label={copy.mode}
              value={params.mode}
              options={MODES.map((value) => ({ value, label: copy.modes[value] }))}
              onChange={(mode) => restart({ mode })}
            />
            <span className="font-mono text-[11px] text-slate-400" translate="no">
              {params.mode === "dual-write"
                ? "index.put({ id, price })"
                : params.mode === "versioned"
                  ? "version_type=external"
                  : "key.ignore=false"}
            </span>
          </ControlColumn>
          <ControlColumn title={copy.orderTitle} tip={copy.orderTip} restarts>
            <fieldset
              disabled={params.mode !== "dual-write"}
              className="min-w-0 disabled:opacity-40"
            >
              <Segmented<WriteOrder>
                label={copy.orderTitle}
                value={params.mode === "dual-write" ? params.writeOrder : "db-first"}
                options={WRITE_ORDERS.map((value) => ({ value, label: copy.orders[value] }))}
                onChange={(writeOrder) => restart({ writeOrder })}
              />
            </fieldset>
          </ControlColumn>
          <ControlColumn title={copy.faultTitle} tip={copy.faultTip} restarts>
            <FaultPicker
              copy={copy}
              value={params.fault}
              outcomes={table.filter(
                (row) =>
                  row.writeOrder ===
                  (params.mode === "dual-write" ? params.writeOrder : "db-first"),
              )}
              onChange={(fault) => restart({ fault })}
            />
            <span className="min-w-0 truncate text-[12px] leading-tight text-slate-500">
              {cdc && params.fault === "reorder" ? copy.cdcReorder : copy.faultDetail[params.fault]}
            </span>
          </ControlColumn>
        </ControlColumns>
      </div>
    </section>
  );
}

/** Faults as segments, each with a dot in its outcome's tone. */
function FaultPicker({
  copy,
  value,
  outcomes,
  onChange,
}: {
  readonly copy: StageCopy;
  readonly value: Fault;
  readonly outcomes: ReturnType<typeof outcomeTable>;
  readonly onChange: (value: Fault) => void;
}) {
  return (
    <Segmented<Fault>
      label={copy.faultTitle}
      value={value}
      options={FAULTS.map((fault) => {
        const outcome = outcomes.find((row) => row.fault === fault)?.outcome ?? "consistent";
        return {
          value: fault,
          label: (
            <span className="inline-flex items-center gap-1.5" title={copy.outcomes[outcome]}>
              {copy.faults[fault]}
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
