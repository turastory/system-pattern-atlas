import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/cascading-failure/copy";
import { TICK_MS } from "@/entities/pattern/catalog/cascading-failure/simulation";
import {
  checkQueue,
  queueTone,
  recentSuccess,
  replicaLane,
  replicaTone,
  stagePhase,
} from "@/entities/pattern/catalog/cascading-failure/stage";
import { replayScene, type CascadeRun } from "@/entities/pattern/catalog/cascading-failure/story";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane, Node, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const HEIGHT = 248;
/** The thumbnail's layout at twice the size. */
const Y = 118;
const REPLICA_X = 40;
const REPLICA_YS = [54, 98, 142, 186] as const;
const BALANCER_X = 132;
const FRONTEND_X = 224;
const USERS_X = 312;
const POOL_SLOTS = 10;

/** Simulated ms per real ms: a run of up to 23.5 s plays in under 8 s. */
const SPEED = 3;
const HOLD_MS = 1_200;

/** The status line: before the trigger, then the stage's phase. */
export function statusAt(run: CascadeRun, ms: number, copy: Copy): string {
  const sim = replayScene(run, ms);
  const phase = stagePhase(sim);
  return phase.kind === "steady" ? copy.story.steady : copy.status[phase.kind];
}

const percent = (share: number) => (share === -1 ? "-" : `${Math.round(share * 100)}%`);

/**
 * One fixed run of the cascading failure model, looping like the card thumbnail at twice its
 * size and without controls: the four servers with their queues, the load balancer, the
 * frontend's thread pool, the users' two endpoints with their success over the last second,
 * and a status line.
 */
export function CascadeScene({ run }: { readonly run: CascadeRun }) {
  const copy = COPY[useLocale()];
  const period = run.runMs / SPEED + HOLD_MS;
  const time = useLoopTime(period, period - 1);
  const ms = Math.min(run.runMs, Math.floor((time * SPEED) / TICK_MS) * TICK_MS);
  const sim = useMemo(() => replayScene(run, ms), [run, ms]);
  const views = sim.replicaViews();
  const check = checkQueue(sim);
  const search = recentSuccess(sim, "search");
  const profile = recentSuccess(sim, "profile");
  const poolFull = sim.busyThreads >= sim.params.threads * 0.95;
  const busy = Math.min(POOL_SLOTS, Math.ceil((sim.busyThreads / sim.params.threads) * POOL_SLOTS));
  const searchTone: Tone = search !== -1 && search < 0.99 ? "fail" : "on";
  const profileTone: Tone = profile !== -1 && profile < 0.99 ? "fail" : "on";
  const phase = stagePhase(sim);
  const statusTone: Tone =
    phase.kind === "steady" || phase.kind === "recovered"
      ? "on"
      : phase.kind === "contained"
        ? "block"
        : "fail";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {`${copy.story.at((sim.now / 1000).toFixed(1))}  ${copy.story.crashes(sim.totals().crashes)}`}
      </Label>
      <Label x={WIDTH - 8} y={12} anchor="end" size={10.5} mono>
        {run.setting}
      </Label>
      <Label x={REPLICA_X} y={30} size={9.5}>
        {copy.story.queue}
      </Label>

      {views.map((view, index) => {
        const lane = replicaLane(view, check);
        const y = REPLICA_YS[index] ?? Y;
        const points: Point[] = [
          [BALANCER_X - 22, Y],
          [REPLICA_X + 44, y],
          [REPLICA_X + 28, y],
        ];
        return (
          <Lane
            key={view.id}
            points={points}
            tone={lane.tone}
            dashed={lane.dashed}
            weight={2}
            arrow={false}
          />
        );
      })}
      <Lane
        points={[
          [FRONTEND_X - 30, Y],
          [BALANCER_X + 24, Y],
        ]}
        tone="on"
        weight={2.4}
      />
      <Lane
        points={[
          [USERS_X - 28, Y - 12],
          [FRONTEND_X + 32, Y - 12],
        ]}
        tone={searchTone}
        weight={2}
      />
      <Lane
        points={[
          [USERS_X - 28, Y + 12],
          [FRONTEND_X + 32, Y + 12],
        ]}
        tone={profileTone}
        weight={2}
      />
      {views.map((view, index) => (
        <Node
          key={view.id}
          x={REPLICA_X}
          y={REPLICA_YS[index] ?? Y}
          w={52}
          h={34}
          radius={7}
          role="service"
          tone={replicaTone(view)}
        >
          <Label
            x={REPLICA_X}
            y={REPLICA_YS[index] ?? Y}
            size={13}
            weight={700}
            tone={view.state === "down" ? "fail" : queueTone(view.queue, check)}
            mono
          >
            {view.state === "down" ? "×" : view.queue}
          </Label>
        </Node>
      ))}
      <Node x={BALANCER_X} y={Y} w={44} h={52} radius={9} role="gate" />
      <Label x={BALANCER_X} y={Y + 42} size={10}>
        {copy.balancer}
      </Label>
      <Node
        x={FRONTEND_X}
        y={Y}
        w={60}
        h={60}
        radius={10}
        role="service"
        glyph="service"
        tone={poolFull ? "fail" : undefined}
        glyphScale={1.1}
      />
      <Cells
        x={FRONTEND_X - 30}
        y={Y + 40}
        w={60}
        h={8}
        slots={POOL_SLOTS}
        gap={1.6}
        tones={Array.from({ length: busy }, () => (poolFull ? "fail" : "on"))}
      />
      <Label x={FRONTEND_X} y={Y + 62} size={10}>
        {copy.threads}
      </Label>
      <Node
        x={USERS_X}
        y={Y}
        w={56}
        h={48}
        radius={10}
        role="client"
        glyph="users"
        glyphScale={0.95}
      />
      <Label x={USERS_X} y={Y - 62} size={10} mono>
        /search
      </Label>
      <ValueLabel x={USERS_X} y={Y - 44} size={15} value={percent(search)} tone={searchTone} />
      <Label x={USERS_X} y={Y + 38} size={10} mono>
        /profile
      </Label>
      <ValueLabel x={USERS_X} y={Y + 56} size={15} value={percent(profile)} tone={profileTone} />

      <Label x={WIDTH / 2} y={234} size={11.5} weight={700} tone={statusTone}>
        {phase.kind === "steady" ? copy.story.steady : copy.status[phase.kind]}
      </Label>
    </Diagram>
  );
}
