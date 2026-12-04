import { COPY } from "@/entities/pattern/catalog/lamport-clock/copy";
import {
  MONGO_RUN,
  type ClusterTimeStep,
} from "@/entities/pattern/catalog/lamport-clock/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, PAPER, STATE, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const ROW_Y = 54;
const ROW_GAP = 26;
const STEP_MS = 900;
const HOLD_MS = 2_600;

/** How each recorded step reads: a jump past the received time is blue, the refusal red. */
function toneOf(step: string): Extract<Tone, "on" | "probe" | "fail"> {
  if (step === "3") return "probe";
  return step === "5" ? "fail" : "on";
}

/**
 * The recorded MongoDB run as a list that fills in step by step: what each command was, and the
 * cluster time the member answered with, as seconds from its wall clock plus the increment.
 */
export function ClusterTimeScene() {
  const copy = COPY[useLocale()].mongo;
  const steps: readonly ClusterTimeStep[] = MONGO_RUN.steps;
  const playMs = steps.length * STEP_MS;
  const time = useLoopTime(playMs + HOLD_MS, playMs);
  const shown = Math.min(steps.length, Math.floor(time / STEP_MS) + 1);
  const ended = time >= playMs;
  const outcomeY = ROW_Y + steps.length * ROW_GAP + 10;

  return (
    <Diagram width={WIDTH} height={outcomeY + 14} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10} mono>
        {copy.header}
      </Label>
      <Label x={8} y={34} anchor="start" size={9.5}>
        {copy.columns.step}
      </Label>
      <Label x={WIDTH - 8} y={34} anchor="end" size={9.5}>
        {copy.columns.time}
      </Label>
      {steps.slice(0, shown).map((step, index) => {
        const y = ROW_Y + index * ROW_GAP;
        const tone = toneOf(step.step);
        const value = step.time ? copy.time(step.time.offsetS, step.time.i) : copy.rejected;
        return (
          <g key={step.step}>
            <rect
              x={4}
              y={y - 11}
              width={WIDTH - 8}
              height={22}
              rx={4}
              fill={tone === "on" ? PAPER : STATE[tone].soft}
              stroke={tone === "on" ? GRID : toneColor(tone)}
              strokeWidth={0.9}
            />
            <Label x={12} y={y} anchor="start" size={10} mono>
              {step.step}
            </Label>
            <Label x={26} y={y} anchor="start" size={10} tone="on">
              {copy.steps[step.step]}
            </Label>
            <Label x={WIDTH - 12} y={y} anchor="end" size={10} weight={650} mono tone={tone}>
              {value}
            </Label>
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 8} y={outcomeY} anchor="end" size={11.5} weight={700} tone="on">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
