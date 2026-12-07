import { COPY } from "@/entities/pattern/catalog/sticky-session/copy";
import {
  SCENES,
  simulate,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/sticky-session/simulation";
import { momentAt, paceOf, playMs } from "@/entities/pattern/catalog/sticky-session/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Packet } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card runs the model once. */
const RUN = simulate(SCENES[THUMBNAIL_SCENE]);
const PACE = paceOf(RUN);
const LENGTH = playMs(RUN, PACE);
const HOLD_MS = 1_400;
const BACKEND_Y: Record<string, number> = { a: 14, b: 44, c: 74 };

/**
 * The card loop: nine users pinned by a sticky cookie to a, b or c. c is removed between two
 * rounds, and only its users get a 401 and log in again on a or b.
 */
export function StickySessionThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + HOLD_MS, LENGTH);
  const moment = momentAt(RUN, PACE, Math.min(time, LENGTH));
  const done = RUN.steps.slice(0, moment.done);
  const current = moment.current ? RUN.steps[moment.current.index] : undefined;
  const dot = (user: number) => [14 + (user % 3) * 14, 30 + Math.floor(user / 3) * 18] as const;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {Array.from({ length: RUN.scenario.users }, (_, user) => {
            const last = done.filter((step) => step.user === user).at(-1);
            const bad = last?.status === 401;
            const [x, y] = dot(user);
            return (
              <circle
                key={user}
                cx={x}
                cy={y}
                r={5}
                fill={bad ? STATE.fail.strong : ROLE_FILL.client}
                stroke={bad ? STATE.fail.strong : INK}
                strokeWidth={0.9}
              />
            );
          })}
          <rect x={62} y={40} width={34} height={22} rx={5} fill={ROLE_FILL.gate} stroke={INK} />
          <Label x={79} y={51} size={7.5} weight={600} tone="on">
            LB
          </Label>
          {RUN.before.map((backend) => {
            const y = BACKEND_Y[backend] ?? 0;
            const gone = moment.afterEvent && !RUN.after.includes(backend);
            return (
              <g key={backend} opacity={gone ? 0.4 : 1}>
                <line x1={96} y1={51} x2={124} y2={y + 11} stroke={GRID} strokeWidth={0.8} />
                <rect
                  x={124}
                  y={y}
                  width={44}
                  height={22}
                  rx={5}
                  fill={ROLE_FILL.service}
                  stroke={INK}
                  strokeWidth={0.9}
                  strokeDasharray={gone ? "3 2" : undefined}
                />
                <Label x={146} y={y + 11} size={9.5} weight={700} tone="on">
                  {backend}
                </Label>
              </g>
            );
          })}
          {current && moment.current ? (
            <Packet
              points={[
                [52, dot(current.user)[1]],
                [58, 34],
                [100, 34],
                [120, (BACKEND_Y[current.backend] ?? 0) + 11],
              ]}
              t={Math.min(1, moment.current.t * 1.25)}
              tone={current.status === 401 && moment.current.t > 0.6 ? "fail" : "on"}
              r={3}
            />
          ) : null}
          <Label x={8} y={102} anchor="start" size={8} mono tone="fail">
            {copy.unauthorized(done.filter((step) => step.status === 401).length)}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
