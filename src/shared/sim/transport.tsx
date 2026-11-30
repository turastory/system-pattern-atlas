import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { useLocale, type Locale } from "@/shared/i18n/locale";
import { RestartIcon, Segmented } from "@/shared/sim/panel";
import { useTicker } from "@/shared/sim/useTicker";

/*
 * The transport row (play/pause, step, speed, clock, reset) belongs to the stage, not to each
 * demo (see README.md). `SimStage` draws the row and owns play state; a demo joins it with
 * `useStageClock`, which runs the demo's clock and shows its time and status in the row.
 * Demos that don't call `useStageClock` (older entries with their own PlaybackBar) get a row
 * with the reset button only.
 */

/** How far one press of "step" moves the clock. */
export const STEP_MS = 500;

export type StageStatusTone = "ok" | "fail" | "block" | "probe";

/** A short phase shown at the right of the row, e.g. "Outage 2.1s". */
export interface StageStatus {
  readonly text: string;
  readonly tone?: StageStatusTone;
}

const TRANSPORT_COPY: Record<
  Locale,
  { play: string; pause: string; step: string; speed: string; reset: string; time: string }
> = {
  ko: {
    play: "재생",
    pause: "일시 정지",
    step: "0.5초 진행",
    speed: "속도",
    reset: "처음부터",
    time: "시뮬레이션 시간",
  },
  en: {
    play: "Play",
    pause: "Pause",
    step: "Step 0.5 s",
    speed: "Speed",
    reset: "Start over",
    time: "Simulated time",
  },
};

interface Snapshot {
  readonly joined: boolean;
  readonly timeMs: number;
  readonly status: StageStatus | null;
}

/** Time and status published by the demo every frame, read only by the row's readouts. */
class StageStore {
  private snapshot: Snapshot = { joined: false, timeMs: 0, status: null };
  private readonly listeners = new Set<() => void>();
  readonly stepListeners = new Set<(ms: number) => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get = () => this.snapshot;

  publish(change: Partial<Snapshot>) {
    const next = { ...this.snapshot, ...change };
    if (
      next.joined === this.snapshot.joined &&
      next.timeMs === this.snapshot.timeMs &&
      next.status?.text === this.snapshot.status?.text &&
      next.status?.tone === this.snapshot.status?.tone
    )
      return;
    this.snapshot = next;
    for (const listener of this.listeners) listener();
  }
}

interface StageContextValue {
  readonly running: boolean;
  readonly speed: number;
  readonly store: StageStore;
}

const StageContext = createContext<StageContextValue | null>(null);

/**
 * Drives a demo's clock from the stage transport: calls `advance(ms)` every frame while
 * playing (scaled by the chosen speed) and `advance(STEP_MS)` on each step. Publishes `nowMs`
 * and `status` to the row. Outside a SimStage it simply plays at 1x.
 */
export function useStageClock(
  advance: (ms: number) => void,
  nowMs: number,
  status?: StageStatus | null,
): void {
  const stage = useContext(StageContext);
  useTicker(stage ? stage.running : true, advance, { speed: stage?.speed ?? 1 });
  const onStep = useEffectEvent((ms: number) => advance(ms));
  const store = stage?.store;

  useEffect(() => {
    if (!store) return;
    const listener = (ms: number) => onStep(ms);
    store.stepListeners.add(listener);
    store.publish({ joined: true });
    return () => {
      store.stepListeners.delete(listener);
      store.publish({ joined: false, timeMs: 0, status: null });
    };
  }, [store]);

  const statusText = status?.text;
  const statusTone = status?.tone;
  useEffect(() => {
    store?.publish({
      timeMs: nowMs,
      status: statusText === undefined ? null : { text: statusText, tone: statusTone },
    });
  }, [store, nowMs, statusText, statusTone]);
}

const STATUS_CLASS: Record<StageStatusTone, string> = {
  ok: "bg-white text-slate-700 shadow-[inset_0_0_0_1px_#d4d7dc]",
  fail: "bg-red-500 text-white",
  block: "bg-amber-100 text-amber-800",
  probe: "bg-blue-50 text-blue-700",
};

/**
 * The stage surface's top row plus the demo under it. `onReset` remounts the demo (the wrapper
 * changes its key). Light in both site themes: the caller gives the stage background.
 */
export function SimStage({
  onReset,
  children,
}: {
  readonly onReset: () => void;
  readonly children: ReactNode;
}) {
  const copy = TRANSPORT_COPY[useLocale()];
  const [store] = useState(() => new StageStore());
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(1);
  const snapshot = useSyncExternalStore(store.subscribe, store.get, store.get);

  const step = () => {
    setRunning(false);
    for (const listener of store.stepListeners) listener(STEP_MS);
  };

  return (
    <StageContext value={{ running, speed, store }}>
      <div className="flex min-h-10 flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-slate-500">
        {snapshot.joined ? (
          <>
            <button
              type="button"
              onClick={() => setRunning(!running)}
              aria-label={running ? copy.pause : copy.play}
              title={running ? copy.pause : copy.play}
              className="inline-grid size-7 place-items-center rounded-md bg-slate-900 text-white hover:bg-slate-700"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-3">
                {running ? <path d="M5 3h4v14H5zM11 3h4v14h-4z" /> : <path d="M5 3l12 7-12 7z" />}
              </svg>
            </button>
            <button
              type="button"
              onClick={step}
              aria-label={copy.step}
              title={copy.step}
              className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-slate-900 hover:bg-black/5"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-3.5">
                <path d="M4 4l9 6-9 6zM14 4h2v12h-2z" />
              </svg>
              <span className="font-mono text-[12px]">+{STEP_MS / 1000}s</span>
            </button>
            <span aria-hidden="true" className="mx-1.5 h-[18px] w-px bg-slate-300" />
            <span className="max-sm:sr-only">{copy.speed}</span>
            <Segmented
              label={copy.speed}
              mono
              value={speed}
              options={[0.5, 1, 2, 4].map((value) => ({ value, label: `${value}×` }))}
              onChange={setSpeed}
            />
            <span className="flex-1" />
            {snapshot.status ? (
              <span
                role="status"
                className={`max-w-full truncate rounded px-2 py-0.5 font-mono text-[12px] ${STATUS_CLASS[snapshot.status.tone ?? "ok"]}`}
              >
                {snapshot.status.text}
              </span>
            ) : null}
            <span
              aria-label={copy.time}
              className="min-w-12 text-right font-mono text-[13px] text-slate-900 tabular-nums"
            >
              {(snapshot.timeMs / 1000).toFixed(1)}s
            </span>
          </>
        ) : (
          <span className="flex-1" />
        )}
        <button
          type="button"
          onClick={onReset}
          aria-label={copy.reset}
          title={copy.reset}
          className="inline-grid size-7 place-items-center rounded-md text-slate-900 hover:bg-black/5"
        >
          <RestartIcon className="size-3.5" />
        </button>
      </div>
      {children}
    </StageContext>
  );
}
