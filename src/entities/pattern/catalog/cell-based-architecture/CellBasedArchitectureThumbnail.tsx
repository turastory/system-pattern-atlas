import { COPY } from "@/entities/pattern/catalog/cell-based-architecture/copy";
import { RECORDED } from "@/entities/pattern/catalog/cell-based-architecture/recordedRuns";
import {
  caseOf,
  CELLS,
  downAt,
  TENANTS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/cell-based-architecture/simulation";
import { failingTenants } from "@/entities/pattern/catalog/cell-based-architecture/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node } from "@/shared/sim/diagram";
import { toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the recorded case once. */
const RC = caseOf(RECORDED, THUMBNAIL_SCENARIO.case);
const LENGTH = (THUMBNAIL_SCENARIO.to - THUMBNAIL_SCENARIO.from) * THUMBNAIL_SCENARIO.slow;
const ROUTER = { x: 64, y: 50 } as const;
const BANDS = [18, 50, 82] as const;

/**
 * The card loop: the recorded poison request against three cells, through the same model as the
 * chapter scenes. t07's request keeps killing cell-2's hosts, and only cell-2's tenants fail.
 */
export function CellBasedArchitectureThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const at = THUMBNAIL_SCENARIO.from + Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  const failing = failingTenants(RC.requests, at);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {TENANTS.map((tenant) => (
            <circle
              key={tenant}
              cx={12 + ((tenant - 1) % 2) * 10}
              cy={
                (BANDS[Math.floor((tenant - 1) / 4)] ?? 0) -
                6 +
                Math.floor(((tenant - 1) % 4) / 2) * 12
              }
              r={3.6}
              fill={toneColor(failing.has(tenant) ? "fail" : "on")}
            />
          ))}
          {CELLS.map((cell, index) => {
            const y = BANDS[index] ?? 0;
            const down = [0, 1].map((offset) => downAt(RC, index * 2 + offset, at));
            return (
              <g key={cell}>
                <Lane
                  points={[
                    [ROUTER.x + 18, ROUTER.y],
                    [118, y],
                  ]}
                  tone={down.some(Boolean) ? "fail" : "on"}
                  weight={1}
                />
                <rect x={118} y={y - 13} width={48} height={26} rx={4} fill="none" stroke={WIRE} />
                {down.map((isDown, offset) => (
                  <Node
                    key={offset}
                    x={131 + offset * 22}
                    y={y}
                    w={18}
                    h={16}
                    radius={3}
                    role="service"
                    {...(isDown ? { tone: "fail" as const } : {})}
                  />
                ))}
              </g>
            );
          })}
          <Node x={ROUTER.x} y={ROUTER.y} w={36} h={22} radius={4} role="gate" />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
