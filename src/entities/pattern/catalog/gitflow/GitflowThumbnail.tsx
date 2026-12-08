import { COPY } from "@/entities/pattern/catalog/gitflow/copy";
import {
  gitflowGraph,
  result,
  THUMBNAIL,
  type Lane,
} from "@/entities/pattern/catalog/gitflow/simulation";
import { layout, shownAt } from "@/entities/pattern/catalog/gitflow/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const LANES: readonly Lane[] = ["main", "hotfix", "release", "develop", "feature"];
const laneY = (lane: Lane) => 16 + LANES.indexOf(lane) * 20;
const PLACED = layout(gitflowGraph("gitflow"), laneY, 14, 162);
const TAGS = result("gitflow").tags;

/**
 * The card loop: the git-flow graph grows one step at a time; the hotfix leaves main and merges
 * back into main and develop. A tag on main is red while that version charges shipping at the
 * free shipping line.
 */
export function GitflowThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const shown = shownAt(time / (THUMBNAIL.periodMs * 0.8), PLACED.length);
  const visible = PLACED.slice(0, shown);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {LANES.map((lane) => (
            <line
              key={lane}
              x1={8}
              y1={laneY(lane)}
              x2={168}
              y2={laneY(lane)}
              stroke={WIRE}
              strokeWidth={0.4}
            />
          ))}
          {(["main", "develop"] as const).map((lane) => {
            const points = visible.filter((p) => p.step.lane === lane);
            if (points.length === 0) return null;
            return (
              <line
                key={lane}
                x1={points[0]!.at.x}
                y1={laneY(lane)}
                x2={points.at(-1)!.at.x}
                y2={laneY(lane)}
                stroke={INK}
                strokeWidth={1.2}
              />
            );
          })}
          {visible.map(({ step, index, at, from }) => {
            const hot = step.lane === "hotfix" || step.from === "hotfix";
            const tone = hot ? "block" : "probe";
            const tag = step.tag ? TAGS[step.tag] : undefined;
            return (
              <g key={index}>
                {from ? (
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={at.x}
                    y2={at.y}
                    stroke={toneColor(tone)}
                    strokeWidth={hot ? 1.6 : 1}
                  />
                ) : null}
                <circle
                  cx={at.x}
                  cy={at.y}
                  r={tag ? 3.4 : 2.4}
                  fill={toneColor(tag ? (tag.probe.shipping > 0 ? "fail" : "on") : tone)}
                />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
