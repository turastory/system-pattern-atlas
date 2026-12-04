import { COPY } from "@/entities/pattern/catalog/vector-clock/copy";
import { recordedStep } from "@/entities/pattern/catalog/vector-clock/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, PAPER, STATE, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const ROW_Y = 44;
const ROW_GAP = 25;
const STEP_MS = 800;
const HOLD_MS = 2_600;
/** The recorded steps drawn, in order: the sibling case, then the read with allow_mult false. */
const SHOWN = ["2", "3", "4", "5", "6", "7", "13"] as const;

function toneOf(step: string): Extract<Tone, "on" | "block" | "fail"> {
  if (step === "5") return "block";
  return step === "13" ? "fail" : "on";
}

/**
 * The recorded Riak run as a list that fills in step by step: the request, the HTTP status, the
 * value or values returned, and the decoded vector clock. The 300 with two siblings is amber;
 * the read on the bucket type without siblings, where eggs is gone, is red.
 */
export function RiakScene() {
  const copy = COPY[useLocale()].riak;
  const playMs = SHOWN.length * STEP_MS;
  const time = useLoopTime(playMs + HOLD_MS, playMs);
  const shown = Math.min(SHOWN.length, Math.floor(time / STEP_MS) + 1);
  const ended = time >= playMs;
  const footY = ROW_Y + SHOWN.length * ROW_GAP + 8;

  return (
    <Diagram width={WIDTH} height={footY + 12} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={10} mono>
        {copy.header}
      </Label>
      {SHOWN.slice(0, shown).map((id, index) => {
        const step = recordedStep(id);
        const y = ROW_Y + index * ROW_GAP;
        const tone = toneOf(id);
        return (
          <g key={id}>
            <rect
              x={8}
              y={y - 10}
              width={WIDTH - 16}
              height={20}
              rx={4}
              fill={tone === "on" ? PAPER : STATE[tone].soft}
              stroke={tone === "on" ? GRID : toneColor(tone)}
              strokeWidth={0.9}
            />
            <Label x={14} y={y} anchor="start" size={10} weight={650} tone="on">
              {copy.steps[id]}
            </Label>
            <Label x={152} y={y} anchor="start" size={10} weight={650} mono tone={tone}>
              {step.status}
            </Label>
            <Label x={174} y={y} anchor="start" size={9.5} tone="on">
              {step.value}
            </Label>
            <Label x={WIDTH - 14} y={y} anchor="end" size={9.5} mono tone="probe">
              {step.vclock}
            </Label>
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 8} y={footY} anchor="end" size={11.5} weight={700} tone="on">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
