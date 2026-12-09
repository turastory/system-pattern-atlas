import { COPY } from "@/entities/pattern/catalog/pacelc/copy";
import { THUMBNAIL } from "@/entities/pattern/catalog/pacelc/simulation";
import { along } from "@/entities/pattern/catalog/pacelc/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, STATE, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const A = { x: 36, y: 44 } as const;
const C = { x: 140, y: 44 } as const;

/** Moments in the loop, in ms. */
const WRITE_AT = 400;
const ARRIVE_AT = 3200;
const STALE_READ_AT = 1500;
const FRESH_READ_AT = 4000;

/**
 * The card loop: a leader and a far replica C, no partition. A write commits on the leader and
 * travels to C; a read on C before it arrives returns the old value (red), a read after it the
 * new one.
 */
export function PacelcThumbnail() {
  const copy = COPY[useLocale()];
  const t = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const written = t >= WRITE_AT;
  const arrived = t >= ARRIVE_AT;
  const read = t >= FRESH_READ_AT ? "fresh" : t >= STALE_READ_AT ? "stale" : null;
  const [px, py] = along(A.x + 20, A.y, C.x - 20, C.y, (t - WRITE_AT) / (ARRIVE_AT - WRITE_AT));
  const cTone: Tone = read === "stale" ? "fail" : "on";

  const box = (at: { x: number; y: number }, name: string, value: number, tone: Tone) => {
    const state = tone === "fail" ? STATE.fail : undefined;
    return (
      <g>
        <rect
          x={at.x - 20}
          y={at.y - 15}
          width={40}
          height={30}
          rx={6}
          fill={state ? state.soft : ROLE_FILL.store}
          stroke={state ? state.strong : INK}
          strokeWidth={state ? 1.8 : 1.2}
        />
        <Label x={at.x} y={at.y - 6} size={7.5} weight={600}>
          {name}
        </Label>
        <Label x={at.x} y={at.y + 6} size={10} mono weight={700} tone={tone}>
          {String(value)}
        </Label>
      </g>
    );
  };

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <line
            x1={A.x + 20}
            y1={A.y}
            x2={C.x - 20}
            y2={C.y}
            stroke={WIRE}
            strokeWidth={1.4}
            strokeDasharray="3 3"
          />
          {written && !arrived ? <circle cx={px} cy={py} r={3.5} fill={INK} /> : null}
          {box(A, copy.thumb.leader, written ? 2 : 1, "on")}
          {box(C, copy.thumb.replica, arrived ? 2 : 1, cTone)}
          {read ? (
            <Label x={C.x} y={84} size={9} weight={700} tone={read === "stale" ? "fail" : "on"}>
              {read === "stale" ? copy.thumb.stale : copy.thumb.fresh}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
