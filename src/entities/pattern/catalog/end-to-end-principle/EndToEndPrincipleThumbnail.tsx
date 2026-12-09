import { COPY } from "@/entities/pattern/catalog/end-to-end-principle/copy";
import {
  along,
  CHANGED_COLOR,
  CLEAN_COLOR,
  FAIL_COLOR,
  NODE_COUNT,
  SWAP_AT,
  THUMB_TIMELINE,
} from "@/entities/pattern/catalog/end-to-end-principle/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 4_200;
const PERIOD_MS = PLAY_MS + 1_800;
const STILL_AT_MS = PLAY_MS + 100;

const XS = Array.from({ length: NODE_COUNT }, (_, i) => 18 + i * 35);
const Y = 62;
const W = 22;
const px = (pos: number) => XS[0]! + pos * (XS.at(-1)! - XS[0]!);

/**
 * The card loop: a packet crosses three gateways with every hop check passing, the middle gateway
 * changes it, B's end-to-end check rejects the copy, and the resent copy passes.
 */
export function EndToEndPrincipleThumbnail() {
  const copy = COPY[useLocale()];
  const p = Math.min(1, useLoopTime(PERIOD_MS, STILL_AT_MS) / PLAY_MS);
  const isFirst = p < THUMB_TIMELINE.firstTravel[1];
  const isRejected = p >= THUMB_TIMELINE.reject[0] && p < THUMB_TIMELINE.reject[1];
  const isSecond = p >= THUMB_TIMELINE.secondTravel[0] && p < THUMB_TIMELINE.secondTravel[1];
  const isAccepted = p >= THUMB_TIMELINE.secondTravel[1];
  const firstPos = along(p, THUMB_TIMELINE.firstTravel);
  const secondPos = along(p, THUMB_TIMELINE.secondTravel);
  const isChanged = firstPos * (NODE_COUNT - 1) >= SWAP_AT;
  const endStroke = isRejected ? FAIL_COLOR : isAccepted ? CLEAN_COLOR : WIRE;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {XS.slice(1).map((x, i) => (
            <line
              key={x}
              x1={XS[i]! + W / 2}
              x2={x - W / 2}
              y1={Y}
              y2={Y}
              stroke={WIRE}
              strokeWidth={1}
            />
          ))}
          {XS.map((x, i) => {
            const isHost = i === 0 || i === NODE_COUNT - 1;
            const isEnd = i === NODE_COUNT - 1;
            return (
              <rect
                key={x}
                x={x - W / 2}
                y={Y - 8}
                width={W}
                height={16}
                rx={3}
                fill={isHost ? ROLE_FILL.service : ROLE_FILL.gate}
                stroke={isEnd ? endStroke : WIRE}
                strokeWidth={isEnd && endStroke !== WIRE ? 1.8 : 0.8}
              />
            );
          })}
          {isFirst ? (
            <circle
              cx={px(firstPos)}
              cy={Y - 16}
              r={3.6}
              fill={isChanged ? CHANGED_COLOR : CLEAN_COLOR}
            />
          ) : null}
          {isSecond ? <circle cx={px(secondPos)} cy={Y - 16} r={3.6} fill={CLEAN_COLOR} /> : null}
          {isRejected ? (
            <g stroke={FAIL_COLOR} strokeWidth={1.8}>
              <line x1={XS.at(-1)! - 4} x2={XS.at(-1)! + 4} y1={Y - 24} y2={Y - 16} />
              <line x1={XS.at(-1)! + 4} x2={XS.at(-1)! - 4} y1={Y - 24} y2={Y - 16} />
            </g>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
