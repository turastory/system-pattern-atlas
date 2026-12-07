import { COPY } from "@/entities/pattern/catalog/layered-architecture/copy";
import {
  SCENES,
  stateAt,
  THUMBNAIL_SCENE,
  type Scene,
} from "@/entities/pattern/catalog/layered-architecture/simulation";
import {
  layout,
  momentAt,
  pathPoints,
  playMs,
  type Frame,
} from "@/entities/pattern/catalog/layered-architecture/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Packet } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, STATE, type Role } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCENE: Scene = SCENES[THUMBNAIL_SCENE];
const LENGTH = playMs(SCENE);
const HOLD_MS = 1_400;
const FRAME: Frame = { x: 14, w: 148, top: 9, bandH: 17, gap: 8, dbW: 44 };
const RECTS = layout(SCENE, FRAME);
const ROLE: Record<string, Role> = {
  presentation: "client",
  business: "service",
  data: "store",
  db: "store",
};

/**
 * The card loop: an HTTP handler and a report CLI on top, one business box, data access and the
 * database under it. Requests from both entry points pass the same business box; when its rule
 * changes, the box lights up once and both entry points read the new rule.
 */
export function LayeredArchitectureThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + HOLD_MS, LENGTH);
  const moment = momentAt(SCENE, Math.min(time, LENGTH));
  const state = stateAt(SCENE, moment.done);
  const current = moment.current ? SCENE.beats[moment.current.index] : undefined;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {SCENE.boxes.map((item) => {
            const rect = RECTS[item.id];
            if (!rect) return null;
            const changed = state.changed.includes(item.id);
            return (
              <rect
                key={item.id}
                x={rect.x}
                y={rect.y}
                width={rect.w}
                height={rect.h}
                rx={3.5}
                fill={changed ? STATE.probe.soft : ROLE_FILL[ROLE[item.band] ?? "service"]}
                stroke={changed ? STATE.probe.strong : INK}
                strokeWidth={changed ? 1.4 : 0.9}
              />
            );
          })}
          {current?.kind === "call" && moment.current ? (
            <Packet points={pathPoints(SCENE, FRAME, current.path)} t={moment.current.t} r={3.5} />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
