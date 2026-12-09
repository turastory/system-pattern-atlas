import {
  CHARGE_COLOR,
  LOST_COLOR,
  MESSAGE_COLOR,
  timeX,
  WAIT_COLOR,
} from "@/entities/pattern/catalog/fallacies-distributed/stage";
import type { CallResult } from "@/snippets/fallacies-distributed/fallacies";

interface Props {
  readonly calls: readonly CallResult[];
  /** Per-attempt timeout of the client; 0 waits forever. */
  readonly timeoutMs: number;
  /** Virtual time drawn so far. */
  readonly nowMs: number;
  readonly axisMs: number;
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly rowH: number;
  /** Half the gap between the request line (above) and the reply line (below). */
  readonly lane: number;
  readonly stroke: number;
}

/** A lost message: a cross at (x, y). */
function Cross({ x, y, r, stroke }: { x: number; y: number; r: number; stroke: number }) {
  return (
    <g stroke={LOST_COLOR} strokeWidth={stroke * 1.2} strokeLinecap="round">
      <line x1={x - r} x2={x + r} y1={y - r} y2={y + r} />
      <line x1={x - r} x2={x + r} y1={y + r} y2={y - r} />
    </g>
  );
}

/**
 * Charge calls as timelines, one row each: the request above, the server's charge as a dot, the
 * reply below. A lost message stops halfway at a cross; waiting for a timeout or forever is a
 * dashed amber line. Everything after `nowMs` is not drawn yet.
 */
export function CallRows({
  calls,
  timeoutMs,
  nowMs,
  axisMs,
  x0,
  x1,
  y0,
  rowH,
  lane,
  stroke,
}: Props) {
  const x = (ms: number) => timeX(Math.min(ms, nowMs), x0, x1, axisMs);
  const segment = (from: number, to: number, y: number, color: string, dash?: string) =>
    nowMs > from ? (
      <line
        x1={x(from)}
        x2={x(to)}
        y1={y}
        y2={y}
        stroke={color}
        strokeWidth={stroke}
        strokeDasharray={dash}
        strokeLinecap="round"
      />
    ) : null;
  return (
    <g>
      {calls.map((c, row) => {
        const y = y0 + row * rowH;
        let charges = 0;
        return (
          <g key={row}>
            {c.attempts.map((a, i) => {
              const sent = a.startMs + a.requestMs;
              const isLast = i === c.attempts.length - 1;
              const reqEnd = a.requestArrived ? sent : a.startMs + a.requestMs / 2;
              const replyEnd = a.replyArrived ? sent + a.replyMs : sent + a.replyMs / 2;
              const activityEnd = a.requestArrived ? replyEnd : reqEnd;
              const isDuplicate = a.charged && charges++ > 0;
              const waitUntil =
                c.outcome === "hung" && isLast ? axisMs : timeoutMs > 0 ? a.startMs + timeoutMs : 0;
              const isWaiting = !(a.requestArrived && a.replyArrived) && waitUntil > activityEnd;
              return (
                <g key={i}>
                  {segment(a.startMs, reqEnd, y - lane, MESSAGE_COLOR)}
                  {!a.requestArrived && nowMs >= reqEnd ? (
                    <Cross x={x(reqEnd)} y={y - lane} r={lane * 0.9} stroke={stroke} />
                  ) : null}
                  {a.charged && nowMs >= sent ? (
                    <circle
                      cx={x(sent)}
                      cy={y}
                      r={lane * 0.85}
                      fill={isDuplicate ? LOST_COLOR : CHARGE_COLOR}
                    />
                  ) : null}
                  {a.requestArrived ? segment(sent, replyEnd, y + lane, MESSAGE_COLOR) : null}
                  {a.requestArrived && !a.replyArrived && nowMs >= replyEnd ? (
                    <Cross x={x(replyEnd)} y={y + lane} r={lane * 0.9} stroke={stroke} />
                  ) : null}
                  {isWaiting ? segment(activityEnd, waitUntil, y, WAIT_COLOR, "3 2") : null}
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}
