import { COPY } from "@/entities/pattern/catalog/sticky-session/copy";
import {
  outcomeOf,
  SCENES,
  sessionsAt,
  simulate,
  type SceneId,
} from "@/entities/pattern/catalog/sticky-session/simulation";
import { momentAt, paceOf, playMs } from "@/entities/pattern/catalog/sticky-session/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, STATE, type Role } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 250;
const HOLD_MS = 1_800;

const BACKEND_Y: Record<string, number> = { a: 30, b: 74, c: 118, d: 162 };
const BACKEND_X = 256;
const BACKEND_W = 88;
const LB = { x: 134, y: 60, w: 84, h: 36 } as const;

const chipOf = (user: number) => ({
  x: 10 + (user % 3) * 34,
  y: 36 + Math.floor(user / 3) * 26,
});

/** One chapter's scene: a fixed run of the affinity model, one request at a time. */
export function StickySessionScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const run = simulate(SCENES[scene]);
  const pace = paceOf(run);
  const length = playMs(run, pace);
  const time = useLoopTime(length + HOLD_MS, length);
  const moment = momentAt(run, pace, Math.min(time, length));
  const ended = time >= length;
  const outcome = outcomeOf(scene, run);
  const done = run.steps.slice(0, moment.done);
  const failed = done.filter((step) => step.status === 401).length;
  const sessions = sessionsAt(run, moment.done);
  const live = moment.afterEvent ? run.after : run.before;
  const everyone = run.scenario.users + (run.scenario.newUsers ?? 0);
  const store = run.scenario.sessions === "store";
  const current = moment.current ? run.steps[moment.current.index] : undefined;
  const caption = ended
    ? null
    : current
      ? current.kind === "login"
        ? copy.steps.login(`u${current.user + 1}`, current.backend)
        : current.status === 401
          ? copy.steps.miss(`u${current.user + 1}`, current.backend)
          : copy.steps.ok(`u${current.user + 1}`, current.backend)
      : run.scenario.event?.kind === "remove"
        ? copy.steps.removed
        : copy.steps.added;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={10} y={10} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.setup[scene]}
      </Label>
      {(run.scenario.natUsers ?? 0) > 0 ? (
        <g>
          <rect
            x={5}
            y={31}
            width={106}
            height={50}
            rx={6}
            fill="none"
            stroke={INK}
            strokeDasharray="3 3"
          />
          <Label x={8} y={24} anchor="start" size={8.5} mono>
            {`${copy.nat} 203.0.113.10`}
          </Label>
        </g>
      ) : null}
      {Array.from({ length: everyone }, (_, user) => {
        const shown = user < run.scenario.users || moment.afterEvent;
        if (!shown) return null;
        const last = done.filter((step) => step.user === user).at(-1);
        const { x, y } = chipOf(user);
        const bad = last?.status === 401;
        const active = current?.user === user;
        return (
          <g key={user} data-tone={bad ? "fail" : undefined}>
            <rect
              x={x}
              y={y}
              width={30}
              height={18}
              rx={4}
              fill={bad ? STATE.fail.soft : ROLE_FILL.client}
              stroke={bad ? STATE.fail.strong : INK}
              strokeWidth={active ? 2 : bad ? 1.4 : 0.9}
            />
            <Label x={x + 10} y={y + 9} size={8.5} weight={600} tone="on">
              {`u${user + 1}`}
            </Label>
            <Label x={x + 24} y={y + 9} size={8.5} mono tone={bad ? "fail" : "on"}>
              {last?.backend ?? ""}
            </Label>
          </g>
        );
      })}
      <Lane
        points={[
          [114, LB.y + LB.h / 2],
          [LB.x, LB.y + LB.h / 2],
        ]}
        tone="idle"
        weight={1}
      />
      <Box x={LB.x} y={LB.y} w={LB.w} h={LB.h} role="gate" name={copy.balancer}>
        {copy.policy[scene]}
      </Box>
      {store ? (
        <g>
          <Lane
            points={[
              [BACKEND_X - 8, 150],
              [LB.x + LB.w, 150],
            ]}
            tone="idle"
            weight={1}
            dashed
          />
          <Box x={LB.x} y={134} w={LB.w} h={32} role="store" name={copy.store}>
            {copy.sessions(done.filter((step) => step.kind === "login").length)}
          </Box>
        </g>
      ) : null}
      {[...new Set([...run.before, ...run.after])].map((backend) => {
        const y = BACKEND_Y[backend] ?? 0;
        const listed = live.includes(backend);
        const added = !run.before.includes(backend);
        if (added && !moment.afterEvent) return null;
        const served = done.filter((step) => step.kind === "me" && step.backend === backend).length;
        return (
          <g key={backend} opacity={listed ? 1 : 0.5}>
            {listed ? (
              <Lane
                points={[
                  [LB.x + LB.w, LB.y + LB.h / 2],
                  [BACKEND_X - 12, y + 18],
                  [BACKEND_X, y + 18],
                ]}
                tone="idle"
                weight={1}
              />
            ) : null}
            <rect
              x={BACKEND_X}
              y={y}
              width={BACKEND_W}
              height={36}
              rx={7}
              fill={ROLE_FILL.service}
              stroke={INK}
              strokeWidth={1.1}
              strokeDasharray={listed ? undefined : "4 3"}
            />
            <Label x={BACKEND_X + 13} y={y + 18} size={13} weight={700} tone="on">
              {backend}
            </Label>
            {listed ? (
              <>
                {store ? null : (
                  <Label x={BACKEND_X + 56} y={y + 11} size={9} mono tone="on">
                    {copy.sessions(sessions[backend] ?? 0)}
                  </Label>
                )}
                <Label x={BACKEND_X + 56} y={store ? y + 18 : y + 25} size={9} mono>
                  {copy.calls(served)}
                </Label>
              </>
            ) : (
              <Label x={BACKEND_X + 56} y={y + 18} size={9} mono>
                {copy.removed}
              </Label>
            )}
          </g>
        );
      })}
      {current && moment.current ? (
        <Packet
          points={[
            [118, chipOf(current.user).y + 9],
            [126, LB.y - 10],
            [LB.x + LB.w + 8, LB.y - 10],
            [BACKEND_X - 8, (BACKEND_Y[current.backend] ?? 0) + 18],
          ]}
          t={Math.min(1, moment.current.t * 1.25)}
          tone={current.status === 401 && moment.current.t > 0.6 ? "fail" : "on"}
          r={4}
        />
      ) : null}
      <Label x={10} y={208} anchor="start" size={10} mono tone={failed > 0 ? "fail" : "idle"}>
        {copy.unauthorized(failed)}
      </Label>
      {caption ? (
        <Label x={10} y={226} anchor="start" size={10.5} weight={600} tone="on">
          {caption}
        </Label>
      ) : null}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={WIDTH - 8}
          y={242}
          anchor="end"
          size={12}
          weight={700}
          tone={
            outcome === "kept" || outcome === "no-401" || outcome === "new-only" ? "on" : "fail"
          }
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

function Box({
  x,
  y,
  w,
  h,
  role,
  name,
  children,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly role: Role;
  readonly name: string;
  readonly children: string;
}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={ROLE_FILL[role]} stroke={INK} />
      <Label x={x + w / 2} y={y + h / 2 - 7} size={9.5} weight={600} tone="on">
        {name}
      </Label>
      <Label x={x + w / 2} y={y + h / 2 + 7} size={9} mono tone="on">
        {children}
      </Label>
    </g>
  );
}
