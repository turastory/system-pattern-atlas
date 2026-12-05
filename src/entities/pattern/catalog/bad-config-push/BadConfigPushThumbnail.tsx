import { COPY } from "@/entities/pattern/catalog/bad-config-push/copy";
import { stateAt, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/bad-config-push/simulation";
import { serverXs, statusTone } from "@/entities/pattern/catalog/bad-config-push/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS = [36, 86] as const;
const STORE_X = 16;
const SERVER = { w: 8, h: 16, step: 10, gap: 6 } as const;
const ROW_X0 = 40;

/**
 * The card loop: the same bad config goes to two fleets of 12 at 0.8 s. The top fleet takes it
 * all at once and every server turns red; the bottom one takes it in waves with a health
 * check, so only the first server fails and then rolls back.
 */
export function BadConfigPushThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const labels = [copy.thumbGlobal, copy.thumbStaged];
  return (
    <ThumbStage>
      <Diagram width={176} height={112} title={copy.thumbTitle}>
        {THUMBNAIL_SCENARIO.fleets.map((params, row) => {
          const y = ROWS[row] ?? 0;
          const state = stateAt(params, time);
          const xs = serverXs(params.waves, { x0: ROW_X0, step: SERVER.step, gap: SERVER.gap });
          return (
            <g key={row}>
              <Label x={8} y={y - 20} anchor="start" size={9} tone="on">
                {labels[row]}
              </Label>
              <Lane
                points={[
                  [STORE_X + 10, y],
                  [ROW_X0 - SERVER.w / 2 - 3, y],
                ]}
                tone={state.phase.kind === "pushing" ? "on" : "idle"}
                weight={1}
              />
              <Node
                x={STORE_X}
                y={y}
                w={18}
                h={18}
                radius={4}
                role="store"
                glyph="database"
                glyphScale={0.5}
              />
              {state.nodes.map((node) => (
                <Node
                  key={node.index}
                  x={xs[node.index] ?? 0}
                  y={y}
                  w={SERVER.w}
                  h={SERVER.h}
                  radius={2}
                  role="service"
                  tone={statusTone(node.status)}
                />
              ))}
            </g>
          );
        })}
      </Diagram>
    </ThumbStage>
  );
}
