import { COPY } from "@/entities/pattern/catalog/conways-law/copy";
import { DepLine, FnNode, TeamBands } from "@/entities/pattern/catalog/conways-law/ConwayParts";
import { DOMAINS, LAYERS, type Fn } from "@/entities/pattern/catalog/conways-law/recordedRuns";
import { edgeKind, runOf, THUMBNAIL } from "@/entities/pattern/catalog/conways-law/simulation";
import { shownCount, THUMB_GRID } from "@/entities/pattern/catalog/conways-law/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const FNS: readonly Fn[] = DOMAINS.flatMap((d) => LAYERS.map((l) => `${d}/${l}` as Fn));

/**
 * The card loop: layer teams (rows) build the system and its interfaces run between rows; then
 * domain teams (columns) build it and the interfaces run between columns.
 */
export function ConwaysLawThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = time / THUMBNAIL.periodMs;
  const scene = share < 0.45 ? "layer" : "domain";
  const local = scene === "layer" ? share / 0.45 : (share - 0.45) / 0.45;
  const run = runOf(scene);
  const shown = shownCount(run.edges.length, local, 0.05, 0.7);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <g transform="translate(0 6)">
            <TeamBands grid={THUMB_GRID} grouping={scene} />
            {run.edges.slice(0, shown).map((dep) => (
              <DepLine
                key={dep.join(">")}
                grid={THUMB_GRID}
                dep={dep}
                kind={edgeKind(scene, dep)}
                width={1.2}
              />
            ))}
            {FNS.map((fn) => (
              <FnNode key={fn} grid={THUMB_GRID} fn={fn} />
            ))}
          </g>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
