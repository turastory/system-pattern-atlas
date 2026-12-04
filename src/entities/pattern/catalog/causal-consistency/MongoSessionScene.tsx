import { COPY } from "@/entities/pattern/catalog/causal-consistency/copy";
import { recordedStep } from "@/entities/pattern/catalog/causal-consistency/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { FAINT, STATE, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 222;
const X0 = 62;
const X1 = 340;
const AXIS_Y = 182;
const LANE_Y = { write: 62, read: 128 } as const;
/** The drawn window of the recorded run, in ms. */
const START_MS = 1_100;
const END_MS = 6_400;
const PLAY_MS = 5_200;
const HOLD_MS = 2_600;

type Bar = {
  readonly step: string;
  readonly lane: keyof typeof LANE_Y;
  readonly label: (copy: (typeof COPY)["ko" | "en"]["mongo"]) => string;
  readonly tone: Tone;
  readonly side: "above" | "below";
};

const BARS: readonly Bar[] = [
  { step: "3", lane: "write", label: (copy) => copy.insert, tone: "on", side: "above" },
  { step: "4", lane: "read", label: (copy) => copy.plain, tone: "fail", side: "above" },
  { step: "5", lane: "read", label: (copy) => copy.timeout, tone: "block", side: "below" },
  { step: "6", lane: "read", label: (copy) => copy.waited, tone: "on", side: "above" },
];

const x = (t: number) =>
  X0 + ((Math.min(END_MS, Math.max(START_MS, t)) - START_MS) / (END_MS - START_MS)) * (X1 - X0);

/**
 * The recorded MongoDB run as a timeline: Bob's reply is acknowledged by m1 and m2 while m3 is
 * stopped, his plain read on m3 misses it, and his reads in a causally consistent session wait on
 * m3: the first runs out of maxTimeMS, the second answers once m3 is unlocked.
 */
export function MongoSessionScene() {
  const copy = COPY[useLocale()].mongo;
  const elapsed = useLoopTime(PLAY_MS + HOLD_MS, PLAY_MS + 1);
  const now = START_MS + Math.min(1, elapsed / PLAY_MS) * (END_MS - START_MS);
  const ended = elapsed >= PLAY_MS;
  const lock = recordedStep("2");
  const unlock = recordedStep("7");

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header}
      </Label>
      <rect
        x={x(lock.respondedMs)}
        y={LANE_Y.read - 8}
        width={x(Math.min(now, unlock.invokedMs)) - x(lock.respondedMs)}
        height={16}
        fill={STATE.block.soft}
        stroke={STATE.block.strong}
        strokeWidth={0.8}
        strokeDasharray="3 2"
      />
      {(["write", "read"] as const).map((lane) => (
        <TxLane
          key={lane}
          x={8}
          y={LANE_Y[lane]}
          w={X1 - 8}
          label={copy.lanes[lane]}
          chipWidth={50}
          fontSize={10}
        />
      ))}
      {BARS.map((bar) => {
        const step = recordedStep(bar.step);
        if (now < step.invokedMs) return null;
        const done = now >= step.respondedMs;
        const from = x(step.invokedMs);
        const to = Math.max(from + 2, x(Math.min(now, step.respondedMs)));
        const tone: Tone = done ? bar.tone : "on";
        const y = LANE_Y[bar.lane];
        return (
          <g key={bar.step}>
            <rect
              x={from}
              y={y - 6}
              width={to - from}
              height={12}
              rx={3}
              fill={tone === "fail" || tone === "block" ? STATE[tone].soft : "white"}
              stroke={toneColor(tone)}
              strokeWidth={done ? 1.3 : 1.8}
            />
            {done ? (
              <Label
                x={Math.min(Math.max((from + to) / 2, X0 + 40), WIDTH - 60)}
                y={bar.side === "above" ? y - 17 : y + 17}
                size={10}
                weight={600}
                tone={tone}
              >
                {bar.label(copy)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {now >= unlock.invokedMs ? (
        <g>
          <line
            x1={x(unlock.invokedMs)}
            x2={x(unlock.invokedMs)}
            y1={LANE_Y.read - 8}
            y2={LANE_Y.read + 8}
            stroke={toneColor("on")}
            strokeWidth={1.6}
          />
          <Label x={x(unlock.invokedMs)} y={LANE_Y.read + 20} size={9} mono>
            {copy.unlock}
          </Label>
        </g>
      ) : null}
      {!ended ? (
        <line
          x1={x(now)}
          x2={x(now)}
          y1={AXIS_Y - 6}
          y2={AXIS_Y}
          stroke={FAINT}
          strokeWidth={1.6}
        />
      ) : null}
      <line x1={X0} x2={X1} y1={AXIS_Y} y2={AXIS_Y} stroke={WIRE} strokeWidth={1} />
      <Label x={X0} y={AXIS_Y + 12} size={9} mono>
        0
      </Label>
      <Label x={X1} y={AXIS_Y + 12} anchor="end" size={9} mono>
        {copy.span(((END_MS - START_MS) / 1000).toFixed(1))}
      </Label>
      {ended ? (
        <Label x={WIDTH - 8} y={210} anchor="end" size={11.5} weight={700} tone="on">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
