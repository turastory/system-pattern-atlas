import { COPY } from "@/entities/pattern/catalog/dns-failover/copy";
import { RECORDED } from "@/entities/pattern/catalog/dns-failover/recordedRuns";
import {
  answerAt,
  caseOf,
  isOk,
  SERVERS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/dns-failover/simulation";
import { shownRequests, stripX, type Strip } from "@/entities/pattern/catalog/dns-failover/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the recorded TTL 5 s case once. */
const RC = caseOf(RECORDED, THUMBNAIL_SCENARIO.case);
const STRIP: Strip = { x: 14, w: 152, from: THUMBNAIL_SCENARIO.from, to: THUMBNAIL_SCENARIO.to };
const LENGTH = (THUMBNAIL_SCENARIO.to - THUMBNAIL_SCENARIO.from) * THUMBNAIL_SCENARIO.slow;
const LANE_Y = [72, 92] as const;

/**
 * The card loop: the recorded TTL 5 s run through the same model and stage helpers as the
 * chapter scenes. a goes down, the record switches to b, and requests keep failing on a until
 * the resolver's cached answer expires.
 */
export function DnsFailoverThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const at = THUMBNAIL_SCENARIO.from + Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  const answer = answerAt(RC, at);
  const cached = answer ? (SERVERS[answer.server] ?? "a") : "a";
  const down = at >= 0;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <rect
            x={62}
            y={14}
            width={52}
            height={30}
            rx={6}
            fill={ROLE_FILL.cache}
            stroke={INK}
            strokeWidth={1}
          />
          <Label x={88} y={24} size={8} tone="on">
            DNS
          </Label>
          <Label x={88} y={36} size={10} weight={700} tone="on" mono>
            {cached}
          </Label>
          {SERVERS.map((server, index) => {
            const failed = index === 0 && down;
            return (
              <g key={server}>
                <rect
                  x={134}
                  y={8 + index * 22}
                  width={30}
                  height={18}
                  rx={5}
                  fill={failed ? STATE.fail.soft : ROLE_FILL.service}
                  stroke={failed ? STATE.fail.strong : INK}
                  strokeWidth={failed ? 1.4 : 1}
                  strokeDasharray={failed ? "3 2" : undefined}
                />
                <Label x={149} y={17 + index * 22} size={9} weight={600} tone="on">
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
              </g>
            );
          })}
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
          {down ? (
            <rect x={stripX(STRIP, 0) - 1} y={60} width={2} height={44} fill={toneColor("fail")} />
          ) : null}
          {RC.switchAt !== null && at >= RC.switchAt ? (
            <rect
              x={stripX(STRIP, RC.switchAt) - 1}
              y={60}
              width={2}
              height={44}
              fill={toneColor("probe")}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
