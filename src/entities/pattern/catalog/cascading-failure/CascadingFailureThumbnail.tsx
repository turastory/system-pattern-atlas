import { COPY } from "@/entities/pattern/catalog/cascading-failure/copy";
import {
  replay,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/cascading-failure/simulation";
import {
  checkQueue,
  recentSuccess,
  replicaLane,
  replicaTone,
} from "@/entities/pattern/catalog/cascading-failure/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane, Node, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const Y = 50;
const REPLICA_X = 20;
const REPLICA_YS = [16, 38, 60, 82] as const;
const BALANCER_X = 66;
const FRONTEND_X = 112;
const USERS_X = 156;
const POOL_SLOTS = 10;

/**
 * The card loop: the same model, stage helpers and copy as the detail simulation, replaying the
 * scripted run in which the first server dies, health checks pull the others out, the last one
 * crashes and /profile fails on the frontend's full thread pool.
 */
export function CascadingFailureThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const sim = replay(time);
  const views = sim.replicaViews();
  const check = checkQueue(sim);
  const profile = recentSuccess(sim, "profile");
  const poolFull = sim.busyThreads >= sim.params.threads * 0.95;
  const busy = Math.min(POOL_SLOTS, Math.ceil((sim.busyThreads / sim.params.threads) * POOL_SLOTS));
  const profileFailing = profile !== -1 && profile < 0.99;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {views.map((view, index) => {
            const lane = replicaLane(view, check);
            const y = REPLICA_YS[index] ?? Y;
            const points: Point[] = [
              [BALANCER_X - 11, Y],
              [REPLICA_X + 22, y],
              [REPLICA_X + 14, y],
            ];
            return (
              <Lane
                key={view.id}
                points={points}
                tone={lane.tone}
                dashed={lane.dashed}
                weight={1.2}
                arrow={false}
              />
            );
          })}
          <Lane
            points={[
              [FRONTEND_X - 15, Y],
              [BALANCER_X + 12, Y],
            ]}
            tone="on"
            weight={1.6}
          />
          <Lane
            points={[
              [USERS_X - 15, Y - 6],
              [FRONTEND_X + 16, Y - 6],
            ]}
            tone="on"
            weight={1.2}
          />
          <Lane
            points={[
              [USERS_X - 15, Y + 6],
              [FRONTEND_X + 16, Y + 6],
            ]}
            tone={profileFailing ? "fail" : "on"}
            weight={1.2}
          />
          {views.map((view, index) => (
            <Node
              key={view.id}
              x={REPLICA_X}
              y={REPLICA_YS[index] ?? Y}
              w={26}
              h={18}
              radius={4}
              role="service"
              glyph="service"
              tone={replicaTone(view)}
              glyphScale={0.45}
            />
          ))}
          <Node x={BALANCER_X} y={Y} w={22} h={26} radius={5} role="gate" />
          <Node
            x={FRONTEND_X}
            y={Y}
            w={30}
            h={30}
            radius={6}
            role="service"
            glyph="service"
            tone={poolFull ? "fail" : undefined}
            glyphScale={0.62}
          />
          <Cells
            x={FRONTEND_X - 15}
            y={Y + 20}
            w={30}
            h={4}
            slots={POOL_SLOTS}
            gap={0.8}
            tones={Array.from({ length: busy }, () => (poolFull ? "fail" : "on"))}
          />
          <Node
            x={USERS_X}
            y={Y}
            w={30}
            h={30}
            radius={6}
            role="client"
            glyph="users"
            glyphScale={0.62}
          />
          <Label x={USERS_X} y={Y + 24} size={7} mono>
            /profile
          </Label>
          <ValueLabel
            x={USERS_X}
            y={Y + 37}
            size={11}
            value={profile === -1 ? "-" : `${Math.round(profile * 100)}%`}
            tone={profileFailing ? "fail" : "on"}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
