import { COPY } from "@/entities/pattern/catalog/bulkhead/copy";
import { DEPENDENCIES, type Dependency } from "@/entities/pattern/catalog/bulkhead/simulation";
import {
  callPackets,
  FLASH_MS,
  packedPermits,
  recentCount,
} from "@/entities/pattern/catalog/bulkhead/stage";
import {
  replayScene,
  type BulkheadScene as Scene,
} from "@/entities/pattern/catalog/bulkhead/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import type { Tone } from "@/shared/sim/palette";
import { PermitPool } from "@/shared/sim/permits";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 196;
const SERVICE = { x: 34, y: 82, w: 52, h: 40 } as const;
const ROW: Record<Dependency, number> = { inventory: 54, pricing: 110 };
const POOL_X = 94;
const POOL_W = 130;
const DEP = { x: 296, w: 76, h: 30 } as const;
/** The shared pool's box; a pool per dependency sits on that dependency's row. */
const SHARED_BOX = { y: 42, h: 80 } as const;
const SPLIT_H = 26;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One fixed run of the bulkhead model, looping like a card thumbnail with no controls: the
 * service, its permit pool (one shared, or one per dependency) with a letter on every held
 * permit, and inventory and pricing with their rejection counts. The caption names what the run
 * is doing; the totals appear once it ends.
 */
export function BulkheadScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const sim = replayScene(scene, time);
  const ended = time >= scene.runMs;
  const slow = sim.now >= scene.slowFromMs && sim.now < scene.slowToMs;
  const shared = sim.params.isolation === "shared";
  const views = sim.poolViews;
  const waiting = views.reduce((sum, view) => sum + view.waiting.length, 0);
  const rejecting = (d: Dependency) => recentCount(sim, d, "rejected", FLASH_MS) > 0;
  const inventoryPool = views.find((view) => view.name === (shared ? "shared" : "inventory"));
  const inventoryFull =
    (inventoryPool?.running.length ?? 0) >= (inventoryPool?.config.maxConcurrentCalls ?? 1);

  const requestLane = (d: Dependency): Point[] =>
    shared
      ? [
          [SERVICE.x + SERVICE.w / 2 + 1, SERVICE.y],
          [POOL_X - 1, SERVICE.y],
        ]
      : [
          [SERVICE.x + SERVICE.w / 2 + 1, SERVICE.y],
          [POOL_X - 12, ROW[d]],
          [POOL_X - 1, ROW[d]],
        ];
  const callLane = (d: Dependency): Point[] => [
    [POOL_X + POOL_W + 1, ROW[d]],
    [DEP.x - DEP.w / 2 - 3, ROW[d]],
  ];
  const boxes = shared
    ? [{ pool: "shared", label: copy.story.sharedPool, y: SHARED_BOX.y, h: SHARED_BOX.h, rows: 2 }]
    : DEPENDENCIES.map((d) => ({
        pool: d as string,
        label: d as string,
        y: ROW[d] - SPLIT_H / 2,
        h: SPLIT_H,
        rows: 1,
      }));

  const caption = rejecting("pricing")
    ? copy.story.sharedRejecting
    : waiting > 0
      ? copy.story.waitingBehind
      : rejecting("inventory")
        ? slow
          ? copy.story.ownRejecting
          : copy.story.stillFull
        : slow
          ? copy.status.slow(`${((sim.now - scene.slowFromMs) / 1000).toFixed(1)}s`)
          : inventoryFull
            ? copy.story.stillFull
            : copy.story.healthy;
  const { counters } = sim;
  const outcomeTone: Tone = counters.pricing.rejected > 0 ? "fail" : "on";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {DEPENDENCIES.map((d) => (
        <g key={d}>
          <Lane points={requestLane(d)} tone={rejecting(d) ? "block" : "on"} weight={1.4} />
          <Lane
            points={callLane(d)}
            tone={d === "inventory" && slow ? "fail" : "on"}
            weight={1.4}
          />
        </g>
      ))}
      {callPackets(sim).map((packet) => (
        <Packet
          key={packet.key}
          points={
            packet.lane === "request" ? requestLane(packet.dependency) : callLane(packet.dependency)
          }
          t={packet.t}
          tone={packet.tone}
          r={3}
          {...(packet.mark ? { mark: packet.mark } : {})}
        />
      ))}
      <Node
        x={SERVICE.x}
        y={SERVICE.y}
        w={SERVICE.w}
        h={SERVICE.h}
        radius={8}
        role="service"
        glyph="service"
        glyphScale={0.7}
        label={copy.service}
        fontSize={10}
      />
      {boxes.map((box) => {
        const view = views.find((pool) => pool.name === box.pool);
        const size = view?.config.maxConcurrentCalls ?? 0;
        const full = (view?.running.length ?? 0) >= size;
        return (
          <g key={box.pool}>
            <Label x={POOL_X + POOL_W / 2} y={box.y - 8} size={10} tone={full ? "block" : "idle"}>
              {copy.story.pool(box.label, size)}
            </Label>
            <PermitPool
              x={POOL_X}
              y={box.y}
              w={POOL_W}
              h={box.h}
              size={size}
              rows={box.rows}
              pad={4}
              gap={2}
              tagSize={9}
              permits={packedPermits(sim, box.pool)}
              {...(full ? { tone: "block" as const } : {})}
            />
          </g>
        );
      })}
      {waiting > 0 ? (
        <Label x={POOL_X + POOL_W / 2} y={SHARED_BOX.y + SHARED_BOX.h + 10} size={10} tone="block">
          {copy.waiting(waiting)}
        </Label>
      ) : null}
      {DEPENDENCIES.map((d) => (
        <g key={d}>
          <Node
            x={DEP.x}
            y={ROW[d]}
            w={DEP.w}
            h={DEP.h}
            radius={6}
            role="service"
            label={d}
            fontSize={10}
            {...(d === "inventory" && slow
              ? { tone: "fail" as const }
              : rejecting(d)
                ? { tone: "block" as const }
                : {})}
          />
          <Label
            x={DEP.x}
            y={ROW[d] + DEP.h / 2 + 10}
            size={10}
            tone={counters[d].rejected > 0 ? "block" : "idle"}
          >
            {copy.rejectedCount(counters[d].rejected)}
          </Label>
        </g>
      ))}

      {ended ? (
        <Label x={WIDTH - 10} y={180} anchor="end" size={12} weight={700} tone={outcomeTone}>
          {copy.story.outcome(counters.pricing.rejected, counters.inventory.rejected)}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={180} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      )}
    </Diagram>
  );
}
