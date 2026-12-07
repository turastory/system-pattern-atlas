import { COPY } from "@/entities/pattern/catalog/service-discovery/copy";
import { RECORDED } from "@/entities/pattern/catalog/service-discovery/recordedRuns";
import {
  B,
  caseOf,
  eventAt,
  isOk,
  listAt,
  SERVERS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/service-discovery/simulation";
import {
  shownRequests,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/service-discovery/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the recorded watch case once. */
const RC = caseOf(RECORDED, THUMBNAIL_SCENARIO.case);
const STRIP: Strip = { x: 18, w: 150, from: THUMBNAIL_SCENARIO.from, to: THUMBNAIL_SCENARIO.to };
const LENGTH = (THUMBNAIL_SCENARIO.to - THUMBNAIL_SCENARIO.from) * THUMBNAIL_SCENARIO.slow;
const LANE_Y = [70, 84, 98] as const;
const KILL = eventAt(RC, "kill b") ?? 0;

/**
 * The card loop: the recorded watch case through the same model and stage helpers as the
 * chapter scenes. b leaves the registry, the client's list follows at once, and c takes over.
 */
export function ServiceDiscoveryThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const at = THUMBNAIL_SCENARIO.from + Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  const list = listAt(RC, at);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <rect x={6} y={16} width={60} height={30} rx={6} fill={ROLE_FILL.client} stroke={INK} />
          <Label x={36} y={31} size={9.5} weight={700} mono tone="on">
            {list.map((index) => SERVERS[index]).join(",") || "-"}
          </Label>
          {SERVERS.map((server, index) => {
            const down = index === B && at >= KILL;
            const listed = list.includes(index);
            return (
              <g key={server}>
                {listed ? (
                  <line
                    x1={66}
                    y1={31}
                    x2={124}
                    y2={8 + index * 18 + 7}
                    stroke={INK}
                    strokeWidth={0.8}
                  />
                ) : null}
                <rect
                  x={124}
                  y={4 + index * 18}
                  width={44}
                  height={15}
                  rx={4}
                  fill={down ? STATE.fail.soft : ROLE_FILL.service}
                  stroke={down ? STATE.fail.strong : INK}
                  strokeWidth={down ? 1.4 : 0.9}
                  strokeDasharray={down ? "3 2" : undefined}
                />
                <Label x={146} y={12 + index * 18} size={8.5} weight={600} tone="on">
                  {server}
                </Label>
                <line
                  x1={STRIP.x}
                  x2={STRIP.x + STRIP.w}
                  y1={LANE_Y[index]}
                  y2={LANE_Y[index]}
                  stroke={GRID}
                  strokeWidth={0.8}
                />
                <Label x={9} y={LANE_Y[index] ?? 0} size={7.5} tone="on">
                  {server}
                </Label>
              </g>
            );
          })}
          {shownRequests(RC.requests, STRIP, at).map((request) => {
            const x = stripX(STRIP, request[0]);
            const y = LANE_Y[Math.max(0, request[1]) as 0 | 1 | 2];
            return (
              <line
                key={request[0]}
                x1={x}
                x2={x}
                y1={y - 5}
                y2={y + 5}
                stroke={toneColor(isOk(request) ? "on" : "fail")}
                strokeWidth={1}
              />
            );
          })}
          {at >= 0 ? (
            <rect x={stripX(STRIP, 0) - 1} y={62} width={2} height={44} fill={toneColor("probe")} />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
