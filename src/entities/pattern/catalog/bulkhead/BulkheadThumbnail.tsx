import { COPY } from "@/entities/pattern/catalog/bulkhead/copy";
import {
  DEPENDENCIES,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
  type Dependency,
} from "@/entities/pattern/catalog/bulkhead/simulation";
import { FLASH_MS, packedPermits, recentCount } from "@/entities/pattern/catalog/bulkhead/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { PermitPool } from "@/shared/sim/permits";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const PANEL_H = 56;
const SERVICE_X = 14;
const POOL_X = 34;
const POOL_W = 96;
const DEP_X = 156;
const DEP_W = 26;

/**
 * The card loop: the thumbnail scenario from simulation.ts, both runs replayed through the same
 * model. Top, one shared pool: slow inventory calls fill every permit and pricing turns amber
 * (rejected). Bottom, a pool per dependency: only inventory's own pool fills.
 */
export function BulkheadThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const slow = THUMBNAIL_SCENARIO.faultAt(time).slow !== null;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <line
            x1={0}
            x2={176}
            y1={PANEL_H}
            y2={PANEL_H}
            stroke="var(--color-stage-grid, #d9dad6)"
          />
          {(["shared", "per-dependency"] as const).map((isolation, index) => {
            const sim = replayThumbnail(isolation, time);
            const top = index * PANEL_H;
            const rows: Record<Dependency, number> = { inventory: top + 17, pricing: top + 39 };
            const cy = top + 28;
            const rejecting = (d: Dependency) => recentCount(sim, d, "rejected", FLASH_MS) > 0;
            const boxes =
              isolation === "shared"
                ? [{ pool: "shared", y: cy - 15, h: 30, rows: 2 }]
                : DEPENDENCIES.map((d) => ({ pool: d, y: rows[d] - 8, h: 16, rows: 1 }));
            return (
              <g key={isolation}>
                {DEPENDENCIES.map((d) => {
                  const lane: Point[] =
                    isolation === "shared"
                      ? [
                          [SERVICE_X + 10, cy],
                          [POOL_X, cy],
                        ]
                      : [
                          [SERVICE_X + 10, cy],
                          [POOL_X - 6, rows[d]],
                          [POOL_X, rows[d]],
                        ];
                  return (
                    <g key={d}>
                      <Lane points={lane} tone={rejecting(d) ? "block" : "on"} weight={1.2} />
                      <Lane
                        points={[
                          [POOL_X + POOL_W, isolation === "shared" ? cy : rows[d]],
                          [DEP_X - DEP_W / 2, rows[d]],
                        ]}
                        tone={d === "inventory" && slow ? "fail" : "on"}
                        weight={1.2}
                      />
                    </g>
                  );
                })}
                <Node
                  x={SERVICE_X}
                  y={cy}
                  w={20}
                  h={26}
                  radius={5}
                  role="service"
                  glyph="service"
                  glyphScale={0.5}
                />
                {boxes.map((box) => {
                  const pool = sim.poolViews.find((view) => view.name === box.pool);
                  const size = pool?.config.maxConcurrentCalls ?? 0;
                  return (
                    <PermitPool
                      key={box.pool}
                      x={POOL_X}
                      y={box.y}
                      w={POOL_W}
                      h={box.h}
                      size={size}
                      rows={box.rows}
                      pad={3}
                      gap={1.5}
                      permits={packedPermits(sim, box.pool).map((permit) => ({
                        tone: permit.tone,
                      }))}
                      {...((pool?.running.length ?? 0) >= size ? { tone: "block" as const } : {})}
                    />
                  );
                })}
                {DEPENDENCIES.map((d) => (
                  <Node
                    key={d}
                    x={DEP_X}
                    y={rows[d]}
                    w={DEP_W}
                    h={16}
                    radius={4}
                    role="service"
                    {...(d === "inventory" && slow
                      ? { tone: "fail" as const }
                      : rejecting(d)
                        ? { tone: "block" as const }
                        : {})}
                  />
                ))}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
