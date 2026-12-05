import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/gray-failure/copy";
import {
  countsAt,
  GRAY_FROM_MS,
  GRAY_HOST,
  HOLD_MS,
  HOSTS,
  inFlightAt,
  lastProbe,
  outAt,
  run,
  RUN_MS,
  totalsAt,
  type Host,
  type Params,
} from "@/entities/pattern/catalog/gray-failure/simulation";
import { captionText, headerText, outcomeOf } from "@/entities/pattern/catalog/gray-failure/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 226;
const LB = { x: 124, y: 108 } as const;
const USERS = { x: 36, y: 108 } as const;
const HOST_X = 296;
const HOST_Y: Record<Host, number> = { a: 50, b: 108, c: 166 };
const NODE = { w: 58, h: 34 } as const;

const laneTo = (host: Host): Point[] => [
  [LB.x + 30, LB.y],
  [HOST_X - NODE.w / 2 - 3, HOST_Y[host]],
];

/**
 * One fixed run: users, the load balancer and three hosts, with requests travelling out and
 * back (red when they fail), each host's last health probe and failure count, and a host taken
 * out of rotation drawn with a dashed lane and its reason under it. The caption names the phase; the outcome shows at
 * the end.
 */
export function GrayFailureScene({ params }: { readonly params: Params }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => run(params), [params]);
  const time = useLoopTime(RUN_MS + HOLD_MS, RUN_MS);
  const now = Math.min(time, RUN_MS);
  const ended = time >= RUN_MS;
  const counts = countsAt(trace, now);
  const totals = totalsAt(trace, now);
  const outcome = outcomeOf(trace, RUN_MS, copy);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={10.5} weight={650}>
        {headerText(trace, copy)}
      </Label>
      <Lane
        points={[
          [USERS.x + 26, USERS.y],
          [LB.x - 30, LB.y],
        ]}
        tone="on"
        weight={1.4}
      />
      <Node
        x={USERS.x}
        y={USERS.y}
        w={50}
        h={40}
        radius={7}
        role="client"
        glyph="users"
        glyphScale={0.7}
        label={copy.users}
        fontSize={10}
      />
      <Node
        x={LB.x}
        y={LB.y}
        w={56}
        h={40}
        radius={7}
        role="gate"
        glyph="service"
        glyphScale={0.7}
        label={copy.lb}
        fontSize={10}
      />
      {HOSTS.map((host) => {
        const out = outAt(trace, host, now);
        const gray = host === GRAY_HOST && now >= GRAY_FROM_MS;
        const probe = lastProbe(trace, host, now);
        const points = laneTo(host);
        return (
          <g key={host}>
            <Lane points={points} tone={out ? "idle" : "on"} weight={1.3} dashed={out !== null} />
            <Node
              x={HOST_X}
              y={HOST_Y[host]}
              w={NODE.w}
              h={NODE.h}
              radius={7}
              role="service"
              label={host}
              fontSize={12}
              tone={gray && out === null ? "fail" : undefined}
            />
            <Label
              x={HOST_X}
              y={HOST_Y[host] + NODE.h / 2 + 10}
              size={8.5}
              mono
              tone={counts[host].failed > 0 ? "fail" : "idle"}
            >
              {out
                ? copy.hostOut(copy.out[out], counts[host].failed)
                : copy.host(
                    probe ? copy.probe[probe.ok ? "ok" : "failed"] : "-",
                    counts[host].failed,
                  )}
            </Label>
          </g>
        );
      })}
      {inFlightAt(trace, now).map((request) => {
        const points = laneTo(request.host);
        const back = request.t >= 0.5;
        return (
          <Packet
            key={request.sentAt}
            points={back ? [...points].reverse() : points}
            t={back ? (request.t - 0.5) * 2 : request.t * 2}
            tone={back && !request.ok ? "fail" : "on"}
            r={3.4}
          />
        );
      })}

      <Label x={8} y={214} anchor="start" size={10} mono tone={totals.failed > 0 ? "fail" : "idle"}>
        {copy.failed(totals.failed, totals.answered)}
      </Label>
      {ended ? (
        <Label x={WIDTH - 8} y={214} anchor="end" size={11} weight={700} tone={outcome.tone}>
          {outcome.text}
        </Label>
      ) : (
        <Label x={WIDTH - 8} y={214} anchor="end" size={10.5} tone="on">
          {captionText(trace, now, copy)}
        </Label>
      )}
    </Diagram>
  );
}
