import type { JobRun } from "@/snippets/no-timeout/pool";
import { GRID, INK, STATE } from "@/shared/sim/palette";

interface Props {
  readonly runs: readonly JobRun[];
  readonly workers: number;
  /** Virtual time drawn so far. */
  readonly nowMs: number;
  readonly axisMs: number;
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly rowH: number;
  readonly stroke: number;
}

/**
 * A pool as one timeline per worker: answered calls in ink, waiting in dashed amber, a timed-out
 * call amber with a red end. A call that never ends runs to the drawn time.
 */
export function PoolRows({ runs, workers, nowMs, axisMs, x0, x1, y0, rowH, stroke }: Props) {
  const x = (ms: number) => x0 + (Math.min(ms, nowMs, axisMs) / axisMs) * (x1 - x0);
  return (
    <g>
      {Array.from({ length: workers }, (_, w) => (
        <line
          key={`lane${w}`}
          x1={x0}
          x2={x1}
          y1={y0 + w * rowH}
          y2={y0 + w * rowH}
          stroke={GRID}
          strokeWidth={0.6}
        />
      ))}
      {runs
        .filter((run) => run.startMs < nowMs)
        .map((run) => {
          const y = y0 + run.worker * rowH;
          const isEnded = run.endMs <= nowMs;
          const color = run.outcome === "ok" ? INK : STATE.block.strong;
          return (
            <g key={run.job}>
              <line
                x1={x(run.startMs)}
                x2={Math.max(x(run.startMs) + 0.8, x(run.endMs))}
                y1={y}
                y2={y}
                stroke={color}
                strokeWidth={stroke}
                strokeDasharray={run.outcome === "ok" ? undefined : "3 2"}
              />
              {run.outcome === "timedOut" && isEnded ? (
                <line
                  x1={x(run.endMs)}
                  x2={x(run.endMs)}
                  y1={y - stroke * 1.6}
                  y2={y + stroke * 1.6}
                  stroke={STATE.fail.strong}
                  strokeWidth={stroke}
                />
              ) : null}
            </g>
          );
        })}
    </g>
  );
}
