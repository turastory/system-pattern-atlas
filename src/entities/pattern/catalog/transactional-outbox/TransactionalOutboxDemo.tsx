import { useMemo, useState, type ReactNode } from "react";

import {
  COPY,
  eventText,
  type StageCopy,
} from "@/entities/pattern/catalog/transactional-outbox/copy";
import {
  crashPointsFor,
  MODES,
  outcomeTable,
  runScenario,
  stateAt,
  STEP_MS,
  type CrashPoint,
  type Mode,
  type StageState,
  type Trace,
} from "@/entities/pattern/catalog/transactional-outbox/simulation";
import { OUTCOME_TONE, packetsFor } from "@/entities/pattern/catalog/transactional-outbox/stage";
import { useLocale } from "@/shared/i18n/locale";
import { PlaybackBar, Segmented, Slider, Toggle } from "@/shared/sim/controls";
import { useTicker } from "@/shared/sim/useTicker";
import { FlowRow, Lanes, TONE_FILL, type Tone } from "@/shared/sim/visuals";

/** Time the stage keeps showing the end of a run before it stops. */
const END_PAUSE_MS = 800;

export function TransactionalOutboxDemo() {
  const copy = COPY[useLocale()];
  const [mode, setMode] = useState<Mode>("dual-write-commit-first");
  const [crashAfter, setCrashAfter] = useState<CrashPoint>("commit");
  const [pollIntervalMs, setPollIntervalMs] = useState(1000);
  const [idempotentConsumer, setIdempotentConsumer] = useState(false);
  const [now, setNow] = useState(0);
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(1);

  const trace = useMemo(
    () => runScenario({ mode, crashAfter, pollIntervalMs, idempotentConsumer }),
    [mode, crashAfter, pollIntervalMs, idempotentConsumer],
  );
  const table = useMemo(
    () => outcomeTable(mode, pollIntervalMs, idempotentConsumer),
    [mode, pollIntervalMs, idempotentConsumer],
  );
  const endAt = trace.endsAt + END_PAUSE_MS;

  const advance = (ms: number) => {
    const next = Math.min(now + ms, endAt);
    setNow(next);
    if (next >= endAt) setRunning(false);
  };
  useTicker(running, advance, { speed });

  const restart = () => {
    setNow(0);
    setRunning(true);
  };
  const change = (apply: () => void) => {
    apply();
    restart();
  };

  const { state, index } = stateAt(trace, now);
  const outboxMode = mode === "outbox-polling" || mode === "outbox-cdc";
  const finished = now >= trace.endsAt;

  return (
    <section aria-label={copy.title} className="grid w-full max-w-3xl gap-2 text-slate-900">
      <PlaybackBar
        running={running}
        onRunningChange={(next) => (next && now >= endAt ? restart() : setRunning(next))}
        onStep={() => advance(STEP_MS)}
        speed={speed}
        onSpeedChange={setSpeed}
        copy={copy.playback}
      >
        {copy.clock((now / 1000).toFixed(1))}
      </PlaybackBar>

      <div className="overflow-x-auto">
        <Segmented
          label={copy.modeLabel}
          value={mode}
          options={MODES.map((value) => ({ value, label: copy.modes[value] }))}
          onChange={(value) =>
            change(() => {
              setMode(value);
              // Keep the crash point when the new mode has the same step.
              if (!crashPointsFor(value).includes(crashAfter)) setCrashAfter("none");
            })
          }
        />
      </div>

      <div className="rounded-lg border border-slate-200 bg-white px-3 pt-2">
        <FlowRow
          title={copy.title}
          width={500}
          height={64}
          y={22}
          nodeWidth={84}
          fontSize={11}
          nodes={[
            { id: "service", label: copy.nodes.service, x: 46, ...badge(copy, state, "service") },
            { id: "db", label: copy.nodes.db, x: 148, ...dbBadge(copy, state) },
            {
              id: "relay",
              label: copy.nodes.relay,
              x: 250,
              ...(outboxMode
                ? badge(copy, state, "relay")
                : { badge: copy.unused, badgeTone: "idle" as const }),
            },
            {
              id: "broker",
              label: copy.nodes.broker,
              x: 352,
              badge: copy.copies(state.topic),
              badgeTone: state.topic > 1 ? "warn" : state.topic === 1 ? "ok" : "idle",
            },
            {
              id: "consumer",
              label: copy.nodes.consumer,
              x: 454,
              ...(state.down.includes("consumer")
                ? { badge: copy.down, badgeTone: "fail" as const }
                : {
                    badge: copy.appliedBadge(state.applied),
                    badgeTone:
                      state.applied > 1
                        ? ("fail" as const)
                        : state.applied === 1
                          ? ("ok" as const)
                          : ("idle" as const),
                  }),
            },
          ]}
          packets={packetsFor(trace, now)}
        />
        <OutcomeLine copy={copy} trace={trace} finished={finished} />
      </div>

      <Tables copy={copy} state={state} mode={mode} idempotent={idempotentConsumer} />

      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-1">
          <Lanes
            title={copy.logTitle}
            lanes={[{ id: "log", label: copy.logTitle }]}
            steps={trace.events.map((event) => ({
              lane: "log",
              text: `${copy.short[event.actor]}: ${eventText(copy, event.kind, outboxMode, event.offset)}`,
              tone:
                event.kind === "crash" || event.kind === "rollback"
                  ? "fail"
                  : event.kind === "skip-duplicate" || (event.offset ?? 0) > 0
                    ? "warn"
                    : event.kind === "restart"
                      ? undefined
                      : "ok",
            }))}
            current={finished ? trace.events.length : index}
          />
        </div>

        <div className="grid content-start gap-2 rounded-lg border border-slate-200 bg-white p-3">
          <div className="grid gap-1">
            <p className="text-[11px] text-slate-500">{copy.crashTitle}</p>
            <div role="radiogroup" aria-label={copy.crashTitle} className="grid gap-0.5">
              {table.map((row) => (
                <button
                  key={row.crashAfter}
                  type="button"
                  role="radio"
                  aria-checked={row.crashAfter === crashAfter}
                  onClick={() => change(() => setCrashAfter(row.crashAfter))}
                  title={copy.crashHint}
                  className="flex min-h-6 items-center justify-between gap-2 rounded px-2 text-left text-[11px] text-slate-700 hover:bg-slate-50 aria-checked:bg-slate-900 aria-checked:text-white"
                >
                  <span className="min-w-0 truncate font-mono">
                    {row.crashAfter === "none"
                      ? copy.crashNone
                      : copy.crashAfter(eventText(copy, row.crashAfter, outboxMode))}
                  </span>
                  <OutcomeChip copy={copy} outcome={row.outcome} />
                </button>
              ))}
            </div>
          </div>
          <Toggle
            label={copy.idempotent}
            checked={idempotentConsumer}
            onChange={(checked) => change(() => setIdempotentConsumer(checked))}
          />
          <div className={mode === "outbox-polling" ? "" : "opacity-40"}>
            <Slider
              label={`${copy.pollInterval} (pollIntervalMs)`}
              value={pollIntervalMs}
              min={500}
              max={3000}
              step={500}
              format={(value) => `${value / 1000}s`}
              onChange={(value) => change(() => setPollIntervalMs(value))}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function badge(copy: StageCopy, state: StageState, actor: "service" | "relay") {
  return state.down.includes(actor)
    ? { badge: copy.down, badgeTone: "fail" as const }
    : { badge: copy.up, badgeTone: "ok" as const };
}

function dbBadge(copy: StageCopy, state: StageState) {
  const tone: Record<StageState["order"], Tone> = {
    none: "idle",
    pending: "warn",
    committed: "ok",
    "rolled-back": "reject",
  };
  return state.order === "none"
    ? {}
    : { badge: copy.tables.orderState[state.order], badgeTone: tone[state.order] };
}

function OutcomeChip({
  copy,
  outcome,
}: {
  readonly copy: StageCopy;
  readonly outcome: keyof StageCopy["outcomes"];
}) {
  return (
    <span
      className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold text-white"
      style={{ backgroundColor: TONE_FILL[OUTCOME_TONE[outcome]] }}
    >
      {copy.outcomes[outcome]}
    </span>
  );
}

function OutcomeLine({
  copy,
  trace,
  finished,
}: {
  readonly copy: StageCopy;
  readonly trace: Trace;
  readonly finished: boolean;
}) {
  return (
    <div
      aria-live="polite"
      data-outcome={finished ? trace.outcome : "running"}
      className="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1 border-t border-slate-100 py-1.5"
    >
      <span className="text-[11px] text-slate-500">{copy.outcomeTitle}</span>
      {finished ? (
        <>
          <OutcomeChip copy={copy} outcome={trace.outcome} />
          <span className="text-xs text-slate-700">{copy.outcomeDetail[trace.outcome]}</span>
        </>
      ) : (
        <span className="text-xs text-slate-500">{copy.running}</span>
      )}
      {trace.publishDelayMs !== undefined ? (
        <span className="ml-auto text-[11px] tabular-nums text-slate-500">
          {copy.publishDelay(trace.publishDelayMs)}
        </span>
      ) : null}
    </div>
  );
}

function Tables({
  copy,
  state,
  mode,
  idempotent,
}: {
  readonly copy: StageCopy;
  readonly state: StageState;
  readonly mode: Mode;
  readonly idempotent: boolean;
}) {
  const t = copy.tables;
  const outboxMode = mode === "outbox-polling" || mode === "outbox-cdc";
  const orderRow =
    state.order === "none" ? null : (
      <Row
        tone={state.order === "rolled-back" ? "reject" : state.order === "pending" ? "warn" : "ok"}
        struck={state.order === "rolled-back"}
      >
        o-1, c-7, 4200 <Note>{t.orderState[state.order]}</Note>
      </Row>
    );
  const outboxRow =
    !outboxMode || state.outbox === "none" ? null : (
      <Row
        tone={
          state.outbox === "rolled-back" ? "reject" : state.outbox === "pending" ? "warn" : "ok"
        }
        struck={state.outbox === "rolled-back"}
      >
        m-1, order, o-1, OrderCreated{" "}
        <Note>
          {mode === "outbox-polling"
            ? t.sentAt(state.outbox === "sent")
            : t.position(state.relayDone)}
        </Note>
      </Row>
    );
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Card title={t.orders}>{orderRow ?? <Empty>{t.empty}</Empty>}</Card>
      <Card title={t.outbox}>
        {outboxMode ? (outboxRow ?? <Empty>{t.empty}</Empty>) : <Empty>{t.noOutbox}</Empty>}
      </Card>
      <Card title={t.topic}>
        {state.topic === 0 ? (
          <Empty>{t.empty}</Empty>
        ) : (
          Array.from({ length: state.topic }, (_, offset) => (
            <Row key={offset} tone={offset > 0 ? "warn" : "ok"}>
              {offset}: key o-1, id m-1
            </Row>
          ))
        )}
      </Card>
      <Card title={t.consumer}>
        <Row>
          {t.offset} <b className="tabular-nums">{state.consumerOffset}</b>
        </Row>
        <Row>
          {t.processed}: {idempotent ? (state.processedIds > 0 ? "m-1" : t.empty) : t.processedOff}
        </Row>
        <Row tone={state.applied > 1 ? "fail" : undefined}>
          {t.applied} <b className="tabular-nums">{state.applied}</b>
        </Row>
      </Card>
    </div>
  );
}

function Card({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-1 rounded-lg border border-slate-200 bg-white p-2">
      <span className="truncate font-mono text-[11px] font-semibold text-slate-700">{title}</span>
      {children}
    </div>
  );
}

function Row({
  tone,
  struck = false,
  children,
}: {
  readonly tone?: Tone;
  readonly struck?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div
      className={`rounded border-l-4 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-800 ${struck ? "line-through opacity-60" : ""}`}
      style={{ borderLeftColor: tone ? TONE_FILL[tone] : "#e2e8f0" }}
    >
      {children}
    </div>
  );
}

function Note({ children }: { readonly children: ReactNode }) {
  return <span className="ml-1 font-sans text-[10px] text-slate-500">{children}</span>;
}

function Empty({ children }: { readonly children: ReactNode }) {
  return <span className="text-[11px] text-slate-400">{children}</span>;
}
