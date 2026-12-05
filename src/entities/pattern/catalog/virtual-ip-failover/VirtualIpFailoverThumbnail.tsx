import { COPY } from "@/entities/pattern/catalog/virtual-ip-failover/copy";
import { RECORDED } from "@/entities/pattern/catalog/virtual-ip-failover/recordedRuns";
import {
  caseOf,
  holdsVip,
  isOk,
  NODES,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/virtual-ip-failover/simulation";
import {
  shownRequests,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/virtual-ip-failover/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the recorded link-down case once. */
const RC = caseOf(RECORDED, THUMBNAIL_SCENARIO.case);
const STRIP: Strip = { x: 14, w: 152, from: THUMBNAIL_SCENARIO.from, to: THUMBNAIL_SCENARIO.to };
const LENGTH = (THUMBNAIL_SCENARIO.to - THUMBNAIL_SCENARIO.from) * THUMBNAIL_SCENARIO.slow;
const NODE_Y = [8, 32] as const;
const LANE_Y = [74, 94] as const;

/**
 * The card loop: the recorded link-down run through the same model and stage helpers as the
 * chapter scenes. lb1 drops off, requests time out, and the VIP badge moves to lb2.
 */
export function VirtualIpFailoverThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const at = THUMBNAIL_SCENARIO.from + Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {NODES.map((node, index) => {
            const down = index === 0 && at >= 0;
            const y = NODE_Y[index] ?? 0;
            return (
              <g key={node}>
                <rect
                  x={120}
                  y={y}
                  width={44}
                  height={18}
                  rx={5}
                  fill={down ? STATE.fail.soft : ROLE_FILL.gate}
                  stroke={down ? STATE.fail.strong : INK}
                  strokeWidth={down ? 1.4 : 1}
                  strokeDasharray={down ? "3 2" : undefined}
                />
                <Label x={142} y={y + 9} size={8.5} weight={600} tone="on">
                  {node}
                </Label>
                {holdsVip(RC, index, at) ? (
                  <rect
                    x={96}
                    y={y + 4}
                    width={18}
                    height={10}
                    rx={5}
                    fill={STATE.probe.soft}
                    stroke={STATE.probe.strong}
                  />
                ) : null}
                <line
                  x1={STRIP.x}
                  x2={STRIP.x + STRIP.w}
                  y1={LANE_Y[index]}
                  y2={LANE_Y[index]}
                  stroke={GRID}
                  strokeWidth={0.8}
                />
              </g>
            );
          })}
          <rect
            x={14}
            y={18}
            width={40}
            height={20}
            rx={5}
            fill={ROLE_FILL.client}
            stroke={INK}
            strokeWidth={1}
          />
          {shownRequests(RC.requests, STRIP, at).map((request) => {
            const x = stripX(STRIP, request[0]);
            const y = LANE_Y[request[1] === 1 ? 1 : 0];
            return (
              <line
                key={request[0]}
                x1={x}
                x2={x}
                y1={y - 6}
                y2={y + 6}
                stroke={toneColor(isOk(request) ? "on" : "fail")}
                strokeWidth={1}
              />
            );
          })}
          {at >= 0 ? (
            <rect x={stripX(STRIP, 0) - 1} y={62} width={2} height={44} fill={toneColor("fail")} />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
