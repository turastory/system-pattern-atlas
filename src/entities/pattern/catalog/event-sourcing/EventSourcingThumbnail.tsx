import { COPY } from "@/entities/pattern/catalog/event-sourcing/copy";
import {
  eventLabel,
  simulate,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/event-sourcing/simulation";
import { frameAt, playMsOf } from "@/entities/pattern/catalog/event-sourcing/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { INK, PAPER, ROLE_FILL } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card runs the model once. */
const RUN = simulate(THUMBNAIL_SCENE);
const COUNT = RUN.frames.length;
const LENGTH = playMsOf(COUNT);
const HOLD_MS = 1_400;
const CELL_W = 34;

/**
 * The card loop: Opened, +100, -30 and +5 are appended to a stream, then folded from the first
 * event into the balance 75. Nothing is overwritten.
 */
export function EventSourcingThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + HOLD_MS, LENGTH);
  const frame = RUN.frames[frameAt(COUNT, Math.min(time, LENGTH)).index] ?? RUN.frames[0];
  if (!frame) return null;
  const current = frame.caption.kind === "apply" ? frame.caption.version : null;
  const x = (version: number) => 12 + (version - 1) * (CELL_W + 5);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {frame.tape.map((event) => {
            const folded = frame.folded.includes(event.version);
            return (
              <g key={event.version}>
                <rect
                  x={x(event.version)}
                  y={16}
                  width={CELL_W}
                  height={26}
                  rx={4}
                  fill={folded ? ROLE_FILL.service : PAPER}
                  stroke={INK}
                  strokeWidth={current === event.version ? 1.8 : 0.9}
                />
                <Label
                  x={x(event.version) + CELL_W / 2}
                  y={29}
                  size={9}
                  weight={600}
                  mono
                  tone="on"
                >
                  {eventLabel(event)}
                </Label>
              </g>
            );
          })}
          {current !== null ? (
            <Lane
              points={[
                [x(current) + CELL_W / 2, 44],
                [88, 66],
              ]}
              tone="on"
              weight={0.9}
            />
          ) : null}
          <rect x={44} y={68} width={88} height={28} rx={6} fill={ROLE_FILL.service} stroke={INK} />
          <Label x={88} y={82} size={10} weight={700} mono tone="on">
            {frame.state ? copy.balance(frame.state.balance) : ""}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
