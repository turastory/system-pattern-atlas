import { useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/write-skew/copy";
import {
  findRun,
  firstError,
  outcomeOf,
  sessionState,
  STEP_COUNT,
  type Database,
  type Isolation,
  type RunKey,
  type Scenario,
  type Session,
} from "@/entities/pattern/catalog/write-skew/simulation";
import { laneSteps, SESSION_TONE, stepResult } from "@/entities/pattern/catalog/write-skew/stage";
import { VERIFIED } from "@/entities/pattern/catalog/write-skew/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import { PlaybackBar, Segmented, Toggle } from "@/shared/sim/controls";
import { useTicker } from "@/shared/sim/useTicker";
import { Lanes } from "@/shared/sim/visuals";

const STEP_MS = 1200;
const ISOLATIONS: readonly Isolation[] = ["READ COMMITTED", "REPEATABLE READ", "SERIALIZABLE"];
const SCENARIOS: readonly Scenario[] = ["doctors", "booking", "booking-empty"];
const SESSIONS: readonly Session[] = ["T1", "T2"];

export function WriteSkewDemo() {
  const copy = COPY[useLocale()];
  const [key, setKey] = useState<RunKey>({
    db: "postgresql",
    scenario: "doctors",
    isolation: "REPEATABLE READ",
    lockingRead: false,
  });
  const [cursor, setCursor] = useState(0);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const elapsed = useRef(0);

  const run = findRun(VERIFIED, key);
  const done = cursor >= STEP_COUNT;

  useTicker(
    running,
    (ms) => {
      elapsed.current += ms;
      if (elapsed.current < STEP_MS) return;
      elapsed.current = 0;
      // useTicker calls the latest callback, so `cursor` is current here.
      const next = Math.min(STEP_COUNT, cursor + 1);
      setCursor(next);
      if (next === STEP_COUNT) setRunning(false);
    },
    { speed },
  );

  const update = (change: Partial<RunKey>) => setKey((current) => ({ ...current, ...change }));
  const play = (value: boolean) => {
    if (value && done) setCursor(0);
    elapsed.current = 0;
    setRunning(value);
  };

  const issued = cursor > 0 ? run.steps[cursor - 1] : undefined;
  const issuedResult = issued ? stepResult(issued, cursor - 1, cursor, copy) : null;
  const outcome = outcomeOf(run);
  const error = firstError(run);
  const pg = VERIFIED.versions.postgresql?.image ?? "";
  const mysql = VERIFIED.versions.mysql?.image ?? "";

  return (
    <section aria-label={copy.title} className="grid w-full max-w-3xl gap-3 text-slate-900">
      <div className="flex flex-wrap items-center gap-2">
        <PlaybackBar
          running={running}
          onRunningChange={play}
          onStep={() => setCursor((value) => Math.min(STEP_COUNT, value + 1))}
          speed={speed}
          onSpeedChange={setSpeed}
          copy={copy.playback}
        />
        <button
          type="button"
          onClick={() => setCursor((value) => Math.max(0, value - 1))}
          disabled={running || cursor === 0}
          className="min-h-8 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-40"
        >
          {copy.back}
        </button>
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setCursor(0);
          }}
          className="min-h-8 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-700 hover:bg-slate-50"
        >
          {copy.restart}
        </button>
        <span className="ml-auto text-xs tabular-nums text-slate-500">
          {copy.stepOf(cursor, STEP_COUNT)}
        </span>
      </div>

      <div className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-24 shrink-0 text-[11px] text-slate-500">{copy.database}</span>
          <Segmented
            label={copy.database}
            value={key.db}
            options={(["postgresql", "mysql"] as const).map((db: Database) => ({
              value: db,
              label: copy.databases[db],
            }))}
            onChange={(db) => update({ db })}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-24 shrink-0 text-[11px] text-slate-500">{copy.isolation}</span>
          <Segmented
            label={copy.isolation}
            value={key.isolation}
            options={ISOLATIONS.map((isolation) => ({ value: isolation, label: isolation }))}
            onChange={(isolation) => update({ isolation })}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-24 shrink-0 text-[11px] text-slate-500">{copy.scenario}</span>
          <Segmented
            label={copy.scenario}
            value={key.scenario}
            options={SCENARIOS.map((scenario) => ({
              value: scenario,
              label: copy.scenarios[scenario],
            }))}
            onChange={(scenario) => update({ scenario })}
          />
        </div>
        <Toggle
          label={copy.lockingRead}
          checked={key.lockingRead}
          onChange={(lockingRead) => update({ lockingRead })}
        />
        <p className="text-[11px] text-slate-500">{copy.scenarioRule[key.scenario]}</p>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="mb-2 flex flex-wrap gap-2">
          {SESSIONS.map((session) => {
            const state = sessionState(run, session, cursor);
            return (
              <span
                key={session}
                data-session-state={state}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${SESSION_TONE[state]}`}
              >
                {session}: {copy.sessions[state]}
              </span>
            );
          })}
        </div>
        <Lanes
          title={copy.lanesTitle}
          lanes={SESSIONS.map((session) => ({ id: session, label: session }))}
          steps={laneSteps(run, cursor, copy)}
          current={cursor - 1}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid content-start gap-1 rounded-lg border border-slate-200 bg-white p-3">
          <span className="text-[11px] text-slate-500">{copy.currentStep}</span>
          {issued ? (
            <>
              <code className="block break-words font-mono text-[11px] text-slate-800">
                {issued.session}: {issued.statement}
              </code>
              <span
                className={`text-xs ${issuedResult?.tone === "fail" ? "text-rose-700" : issuedResult?.tone === "warn" ? "text-amber-700" : "text-slate-700"}`}
              >
                {copy.result}: {issuedResult?.text}
                {issuedResult?.tone === "fail" ? ` ${issued.message}` : ""}
              </span>
            </>
          ) : (
            <span className="text-xs text-slate-500">{copy.noStep}</span>
          )}
        </div>
        <div
          className={`grid content-start gap-1 rounded-lg border p-3 ${
            !done
              ? "border-slate-200 bg-white"
              : outcome === "anomaly"
                ? "border-rose-300 bg-rose-50"
                : "border-emerald-300 bg-emerald-50"
          }`}
          data-outcome={done ? outcome : "pending"}
        >
          <span className="text-[11px] text-slate-500">{copy.outcomeTitle}</span>
          {done && run.final ? (
            <>
              <strong
                className={`text-sm ${outcome === "anomaly" ? "text-rose-800" : "text-emerald-800"}`}
              >
                {copy.outcomes[outcome]}
              </strong>
              <span className="text-xs text-slate-700">
                {copy.finalState[key.scenario](run.final.count)} ({run.final.state})
              </span>
              {error ? (
                <span className="font-mono text-[11px] text-rose-700">
                  {error.session}: {error.errorCode ? `ERROR ${error.errorCode} ` : "ERROR "}(
                  {error.sqlstate}) {error.message}
                </span>
              ) : null}
              {error ? <span className="text-[11px] text-slate-500">{copy.retryNote}</span> : null}
            </>
          ) : (
            <span className="text-xs text-slate-500">{copy.outcomePending}</span>
          )}
        </div>
      </div>

      <p className="text-[11px] text-slate-500">{copy.recorded(VERIFIED.date, pg, mysql)}</p>
    </section>
  );
}
