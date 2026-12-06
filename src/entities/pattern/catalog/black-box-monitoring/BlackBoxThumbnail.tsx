import { COPY } from "@/entities/pattern/catalog/black-box-monitoring/copy";
import {
  axisX,
  FAIL,
  LINE,
  PASS,
  THUMB,
} from "@/entities/pattern/catalog/black-box-monitoring/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded run. */
const PLAY_MS = 3_800;
const PERIOD_MS = PLAY_MS + 2_200;
const STILL_AT_MS = PLAY_MS + 100;

const P0 = 52;
const P1 = 170;

/**
 * The card loop over the DNS incident: users' successes drop to zero and the outside probe turns
 * red, while the backends' up stays green.
 */
export function BlackBoxThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const now = THUMB.fromS + Math.min(1, elapsed / PLAY_MS) * (THUMB.toS - THUMB.fromS);
  const x = (s: number) => axisX(s, THUMB.fromS, THUMB.toS, P0, P1);
  const users = THUMB.usersOk.map((v, i) => ({ s: THUMB.fromS + i * 2, v }));
  const shownUsers = users.filter((p) => p.s <= now);
  const yUsers = (v: number) => 34 - (v / 22) * 22;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <Label x={4} y={26} anchor="start" size={8} mono tone="on">
            {copy.thumb.users}
          </Label>
          <line x1={P0} x2={P1} y1={34} y2={34} stroke={WIRE} strokeWidth={0.6} />
          {shownUsers.slice(1).map((p, i) => (
            <line
              key={p.s}
              x1={x(shownUsers[i]!.s)}
              x2={x(p.s)}
              y1={yUsers(shownUsers[i]!.v)}
              y2={yUsers(p.v)}
              stroke={LINE}
              strokeWidth={1.3}
            />
          ))}
          <Label x={4} y={63} anchor="start" size={8} mono tone="on">
            {copy.thumb.up}
          </Label>
          <rect x={P0} y={56} width={x(now) - P0} height={10} fill={PASS} />
          <Label x={4} y={93} anchor="start" size={8} mono tone="on">
            {copy.thumb.probe}
          </Label>
          {THUMB.probe.map((v, i) => {
            const from = THUMB.fromS + i * 5;
            const to = Math.min(from + 5, now, THUMB.toS);
            if (to <= from) return null;
            return (
              <rect
                key={from}
                x={x(from)}
                y={86}
                width={x(to) - x(from)}
                height={10}
                fill={v === 1 ? PASS : FAIL}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
