import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/noisy-neighbor/copy";
import {
  NOISY,
  TENANTS,
  TICK_MS,
  type NoisyNeighborSimulation,
} from "@/entities/pattern/catalog/noisy-neighbor/simulation";
import { Replay, tenantTag, tenantViews } from "@/entities/pattern/catalog/noisy-neighbor/stage";
import { TRIGGER_MS, type NeighborRun } from "@/entities/pattern/catalog/noisy-neighbor/story";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane, Node, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const HEIGHT = 248;
/** The thumbnail's panel at about twice the size: tenants, their hands of queues, the server. */
const TENANT_X = 22;
const ROW_TOP = 40;
const ROW_STEP = 20;
const QUEUE_X = 76;
const QUEUE_W = 70;
const SERVER_X = 196;
const VALUE_X = 290;
/** One queue cell stands for this many waiting requests. */
const PER_CELL = 5;
const HOLD_MS = 1_200;

const tenantY = (index: number) => ROW_TOP + ROW_STEP * index;
const MID = tenantY((TENANTS.length - 1) / 2);

function queueY(index: number, count: number): number {
  if (count <= 1) return MID;
  return ROW_TOP + (ROW_STEP * (TENANTS.length - 1) * index) / (count - 1);
}

/** The status line: before tenant-a surges, then whether its neighbors are hurt. */
export function statusOf(sim: NoisyNeighborSimulation, copy: Copy): { text: string; tone: Tone } {
  const phase = sim.phase();
  if (phase === "steady")
    return { text: copy.status.steady(copy.latency(TRIGGER_MS - sim.now)), tone: "idle" };
  return phase === "spreading"
    ? { text: copy.status.spreading, tone: "fail" }
    : { text: copy.status.contained, tone: "on" };
}

/**
 * One fixed run of the noisy neighbor model, looping without controls: the eight tenants with
 * lanes to their hand of queues, the queues as cells (tenant-a's requests in amber), the server's
 * four seats, the neighbors' slowest reply and 429s, tenant-a's 429s, and a status line.
 */
export function NeighborScene({ run }: { readonly run: NeighborRun }) {
  const copy = COPY[useLocale()];
  const period = run.runMs / run.speed + HOLD_MS;
  const time = useLoopTime(period, period - 1);
  const ms = Math.min(run.runMs, Math.floor((time * run.speed) / TICK_MS) * TICK_MS);
  const [replay] = useState(() => new Replay([run.params], TRIGGER_MS));
  const sim = replay.at(ms)[0]!;

  const hands = sim.hands();
  const queues = sim.queueViews();
  const views = tenantViews(sim);
  const triggered = sim.triggeredAt !== null;
  const quiet = views.filter((view) => view.tenant !== NOISY);
  const slowest = Math.max(0, ...quiet.map((view) => view.maxLatencyMs));
  const quietRejected = quiet.reduce((sum, view) => sum + view.rejected, 0);
  const noisyRejected = views.find((view) => view.tenant === NOISY)?.rejected ?? 0;
  const seats = sim.seats();
  const queueH = queues.length <= 1 ? 14 : 10;
  const cells = Math.ceil(sim.params.queueLengthLimit / PER_CELL);
  const status = statusOf(sim, copy);
  const hurt = slowest > 3 * sim.params.serviceMs;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.story.at((sim.now / 1000).toFixed(1))}
      </Label>
      <Label x={WIDTH - 8} y={12} anchor="end" size={10.5} mono>
        {run.setting}
      </Label>

      {TENANTS.map((tenant, index) =>
        (hands[tenant] ?? []).map((queue) => {
          const qy = queueY(queue, queues.length);
          const points: Point[] = [
            [TENANT_X + 13, tenantY(index)],
            [TENANT_X + 20, tenantY(index)],
            [QUEUE_X - 8, qy],
            [QUEUE_X, qy],
          ];
          const noisy = tenant === NOISY && triggered;
          return (
            <Lane
              key={`${tenant}${queue}`}
              points={points}
              tone={noisy ? "block" : "idle"}
              weight={noisy ? 2.2 : 1}
              arrow={false}
            />
          );
        }),
      )}
      {queues.map((queue) => (
        <Lane
          key={queue.index}
          points={[
            [QUEUE_X + QUEUE_W, queueY(queue.index, queues.length)],
            [SERVER_X - 24, MID],
          ]}
          tone={queue.waiting.length > 0 ? "on" : "idle"}
          weight={1}
          arrow={false}
        />
      ))}
      {queues.map((queue) => {
        const tones: Tone[] = [];
        for (let at = 0; at < queue.waiting.length; at += PER_CELL) {
          const group = queue.waiting.slice(at, at + PER_CELL);
          const noisy = group.filter((wait) => wait.tenant === NOISY).length;
          tones.push(noisy * 2 >= group.length ? "block" : "on");
        }
        return (
          <Cells
            key={queue.index}
            x={QUEUE_X}
            y={queueY(queue.index, queues.length) - queueH / 2}
            w={QUEUE_W}
            h={queueH}
            slots={cells}
            gap={1.2}
            tones={tones}
          />
        );
      })}
      {views.map((view, index) => {
        const tone: Tone | undefined =
          view.tenant === NOISY && triggered
            ? "block"
            : view.tenant !== NOISY && view.rejectedNow
              ? "fail"
              : undefined;
        return (
          <Node
            key={view.tenant}
            x={TENANT_X}
            y={tenantY(index)}
            w={28}
            h={17}
            radius={4}
            role="client"
            {...(tone ? { tone } : {})}
          >
            <Label
              x={TENANT_X}
              y={tenantY(index)}
              size={9.5}
              weight={700}
              tone={tone ?? "idle"}
              mono
            >
              {tenantTag(view.tenant)}
            </Label>
          </Node>
        );
      })}

      <Node x={SERVER_X} y={MID} w={48} h={60} radius={9} role="service" glyph="service" />
      <Cells
        x={SERVER_X - 24}
        y={MID + 38}
        w={48}
        h={9}
        slots={sim.params.concurrencyLimit}
        gap={2}
        tones={seats.map((tenant) => (tenant === NOISY ? "block" : "on"))}
      />
      <Label x={SERVER_X} y={MID + 58} size={10}>
        {copy.server}
      </Label>

      <ValueLabel
        x={VALUE_X}
        y={74}
        size={18}
        captionSize={9.5}
        caption={copy.story.neighborWait}
        value={slowest > 0 ? copy.latency(slowest) : "-"}
        tone={hurt ? "fail" : "on"}
      />
      <ValueLabel
        x={VALUE_X}
        y={134}
        size={18}
        captionSize={9.5}
        caption={copy.story.neighbor429}
        value={String(quietRejected)}
        tone={quietRejected > 0 ? "fail" : "on"}
      />
      <ValueLabel
        x={VALUE_X}
        y={194}
        size={18}
        captionSize={9.5}
        caption={copy.story.noisy429}
        value={String(noisyRejected)}
        tone={noisyRejected > 0 ? "block" : "on"}
      />

      <Label x={WIDTH / 2} y={234} size={11.5} weight={700} tone={status.tone}>
        {status.text}
      </Label>
    </Diagram>
  );
}
