import { COPY } from "@/entities/pattern/catalog/flp-impossibility/copy";
import {
  adversaryFrames,
  frameAt,
  senders,
  THUMBNAIL,
} from "@/entities/pattern/catalog/flp-impossibility/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, PAPER, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = adversaryFrames();
const XS = [32, 88, 144] as const;
const Y = 46;
/** Messages run 12 above or below the centre line and start at the circle's rim. */
const LANE = 12;
const RIM = Math.sqrt(15 * 15 - LANE * LANE) + 1;

/**
 * The card loop: the recorded scheduler's first three rounds. Messages flash between the three
 * processes, the round goes up, and every decision stays "?".
 */
export function FlpImpossibilityThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const steps = RUN.events.length;
  const k = frameAt(Math.min(1, time / (THUMBNAIL.periodMs * 0.9)), steps);
  const config = RUN.configs[k] ?? RUN.configs[0];
  const last = k > 0 ? RUN.events[k - 1] : undefined;
  if (!config) return null;
  const round = Math.min(...config.procs.map((p) => p.round));
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {last?.kind === "step"
            ? senders(last.from).map((j) => {
                const dir = j < last.proc ? 1 : -1;
                const y = Y + (j < last.proc ? -LANE : LANE);
                return (
                  <line
                    key={j}
                    x1={(XS[j] ?? 0) + dir * RIM}
                    y1={y}
                    x2={(XS[last.proc] ?? 0) - dir * RIM}
                    y2={y}
                    stroke={toneColor("probe")}
                    strokeWidth={1.5}
                    strokeDasharray="3 2"
                  />
                );
              })
            : null}
          {config.procs.map((p, i) => (
            <g key={i}>
              <circle
                cx={XS[i]}
                cy={Y}
                r={15}
                fill={PAPER}
                stroke={last?.kind === "step" && last.proc === i ? toneColor("probe") : INK}
                strokeWidth={1.5}
              />
              <Label x={XS[i] ?? 0} y={Y + 4} size={11} mono weight={700} tone="on">
                {String(p.x)}
              </Label>
              <Label x={XS[i] ?? 0} y={Y + 28} size={10} mono weight={700} tone="block">
                ?
              </Label>
            </g>
          ))}
          <Label x={88} y={14} size={9} mono tone="idle">
            {`r${round}`}
          </Label>
          <Label x={88} y={100} size={8.5} weight={700} tone="block">
            0 | 1
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
