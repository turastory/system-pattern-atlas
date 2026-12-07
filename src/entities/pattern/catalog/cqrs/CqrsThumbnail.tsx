import { COPY } from "@/entities/pattern/catalog/cqrs/copy";
import { simulate, THUMBNAIL_SCENE } from "@/entities/pattern/catalog/cqrs/simulation";
import { frameAt, playMsOf } from "@/entities/pattern/catalog/cqrs/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { INK, ROLE_FILL, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card runs the model once. */
const RUN = simulate(THUMBNAIL_SCENE);
const COUNT = RUN.frames.length;
const LENGTH = playMsOf(COUNT);
const HOLD_MS = 1_400;

const PATHS: Record<string, readonly Point[]> = {
  command: [
    [20, 56],
    [30, 30],
    [56, 30],
  ],
  query: [
    [20, 56],
    [30, 84],
    [56, 84],
  ],
  projector: [
    [130, 40],
    [150, 56],
    [130, 74],
  ],
};

/**
 * The card loop: a fourth order reaches the write model, a query right after it misses it in
 * the read model, then the projector applies the event and the next query sees it.
 */
export function CqrsThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + HOLD_MS, LENGTH);
  const { index, t } = frameAt(COUNT, Math.min(time, LENGTH));
  const frame = RUN.frames[index] ?? RUN.frames[0];
  if (!frame) return null;
  const behind = frame.checkpoint < frame.log;
  const path = frame.active && time < LENGTH ? PATHS[frame.active] : undefined;
  const missed = frame.caption.kind === "query" && !frame.caption.visible;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane
            points={[
              [134, 40],
              [150, 56],
              [134, 72],
            ]}
            weight={0.8}
          />
          <circle cx={12} cy={56} r={7} fill={ROLE_FILL.client} stroke={INK} />
          <rect x={56} y={16} width={78} height={28} rx={6} fill={ROLE_FILL.store} stroke={INK} />
          <Label x={95} y={30} size={9} weight={600} mono tone="on">
            {copy.orders(frame.orders)}
          </Label>
          <rect
            x={56}
            y={70}
            width={78}
            height={28}
            rx={6}
            fill={ROLE_FILL.cache}
            stroke={behind ? STATE.block.strong : INK}
            strokeWidth={behind ? 1.6 : 1}
          />
          <Label x={95} y={84} size={9} weight={600} mono tone={behind ? "block" : "on"}>
            {copy.rows(frame.readRows)}
          </Label>
          <circle cx={156} cy={56} r={9} fill={ROLE_FILL.worker} stroke={INK} />
          <Label x={156} y={56} size={8} weight={700} mono tone="on">
            {String(frame.checkpoint)}
          </Label>
          {path ? (
            <Packet
              points={path}
              t={Math.min(1, t * 1.3)}
              tone={missed && t > 0.7 ? "block" : "on"}
              r={3.5}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
