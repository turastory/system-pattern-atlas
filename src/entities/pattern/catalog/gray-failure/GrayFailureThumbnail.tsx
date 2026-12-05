import { COPY } from "@/entities/pattern/catalog/gray-failure/copy";
import {
  countsAt,
  GRAY_FROM_MS,
  GRAY_HOST,
  HOSTS,
  inFlightAt,
  lastProbe,
  run,
  THUMBNAIL_SCENARIO,
  type Host,
} from "@/entities/pattern/catalog/gray-failure/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const TRACE = run(THUMBNAIL_SCENARIO.params);
const LB = { x: 34, y: 56 } as const;
const HOST_X = 132;
const HOST_Y: Record<Host, number> = { a: 20, b: 56, c: 92 };
const laneTo = (host: Host): Point[] => [
  [LB.x + 16, LB.y],
  [HOST_X - 16, HOST_Y[host]],
];

/**
 * The card loop: from 1 s host b fails every checkout while its health probe keeps answering
 * 200, so the balancer keeps sending it a third of the requests and its failure count grows.
 */
export function GrayFailureThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(time, THUMBNAIL_SCENARIO.stillAtMs);
  const counts = countsAt(TRACE, now);
  const gray = now >= GRAY_FROM_MS;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {HOSTS.map((host) => (
            <Lane key={host} points={laneTo(host)} tone="on" weight={1} arrow={false} />
          ))}
          <Node
            x={LB.x}
            y={LB.y}
            w={30}
            h={28}
            radius={6}
            role="gate"
            glyph="service"
            glyphScale={0.62}
          />
          {HOSTS.map((host) => {
            const probe = lastProbe(TRACE, host, now);
            return (
              <g key={host}>
                <Node
                  x={HOST_X}
                  y={HOST_Y[host]}
                  w={30}
                  h={24}
                  radius={6}
                  role="service"
                  label={host}
                  fontSize={9}
                  tone={host === GRAY_HOST && gray ? "fail" : undefined}
                />
                {probe ? (
                  <Label
                    x={HOST_X + 20}
                    y={HOST_Y[host] - 6}
                    anchor="start"
                    size={7.5}
                    mono
                    tone="on"
                  >
                    {copy.probe.ok}
                  </Label>
                ) : null}
                {counts[host].failed > 0 ? (
                  <Label
                    x={HOST_X + 20}
                    y={HOST_Y[host] + 6}
                    anchor="start"
                    size={7.5}
                    mono
                    tone="fail"
                  >
                    {`×${counts[host].failed}`}
                  </Label>
                ) : null}
              </g>
            );
          })}
          {inFlightAt(TRACE, now).map((request) => {
            const points = laneTo(request.host);
            const back = request.t >= 0.5;
            return (
              <Packet
                key={request.sentAt}
                points={back ? [...points].reverse() : points}
                t={back ? (request.t - 0.5) * 2 : request.t * 2}
                tone={back && !request.ok ? "fail" : "on"}
                r={2.4}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
