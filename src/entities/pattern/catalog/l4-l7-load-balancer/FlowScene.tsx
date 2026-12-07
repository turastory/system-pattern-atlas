import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/l4-l7-load-balancer/copy";
import {
  BACKENDS,
  simulate,
  type Backend,
} from "@/entities/pattern/catalog/l4-l7-load-balancer/simulation";
import {
  HOLD_MS,
  legAt,
  runEnd,
  tallyAt,
} from "@/entities/pattern/catalog/l4-l7-load-balancer/stage";
import type { FlowScene as Scene } from "@/entities/pattern/catalog/l4-l7-load-balancer/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 250;
const CLIENT_X = 42;
const CLIENT_Y = [62, 104, 146, 188] as const;
const LB = { x: 150, y: 125, w: 58, h: 50 } as const;
const BACKEND_X = 238;
const BACKEND_Y: Record<Backend, number> = { a: 70, b: 125, c: 180 };
const BAR = { x: 266, w: 76, h: 10 } as const;

const clientPath = (client: number): Point[] => [
  [CLIENT_X + 33, CLIENT_Y[client] ?? 0],
  [LB.x - LB.w / 2 - 2, LB.y],
];
const backendPath = (backend: Backend): Point[] => [
  [LB.x + LB.w / 2 + 2, LB.y],
  [BACKEND_X - 18, BACKEND_Y[backend]],
];

/**
 * One fixed run of the L4/L7 model, looping with no controls: four clients on the left send
 * requests through the balancer in the middle to backends a, b, c on the right. Each backend's bar
 * grows with the requests it answered (red for failures). At L4 with kept connections the lines
 * from the balancer show how many connections each backend holds.
 */
export function FlowScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const run = useMemo(() => simulate(scene.params), [scene]);
  const end = runEnd(run);
  const time = useLoopTime(end + HOLD_MS, end);
  const ended = time >= end;
  const { params } = run;
  const tally = tallyAt(run, time);
  const total = run.requests.length;
  const header =
    params.failing !== null
      ? copy.header.fail
      : params.keepAlive
        ? copy.header.keep
        : copy.header.short;
  const pinnedCount = (backend: Backend) =>
    run.pinned.filter((pinned) => pinned === backend).length;
  const isPinned = params.mode === "l4" && params.keepAlive;
  const retrying = run.requests.some((request) => {
    const leg = legAt(request, time);
    return (
      leg?.kind === "toBackend" && request.tried.length > 1 && leg.backend !== request.tried[0]
    );
  });
  const caption =
    params.mode === "l7"
      ? retrying
        ? copy.caption.retry
        : copy.caption.perRequest
      : isPinned
        ? copy.caption.pinned
        : copy.caption.connect;
  const busiest = Math.round(
    (Math.max(...BACKENDS.map((backend) => tally.counts[backend])) / Math.max(1, total)) * 100,
  );

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={10} y={16} anchor="start" size={10.5} mono>
        {header}
      </Label>
      {CLIENT_Y.map((y, client) => (
        <g key={client}>
          <Lane points={clientPath(client)} tone="idle" weight={1.2} arrow={false} />
          <Node
            x={CLIENT_X}
            y={y}
            w={62}
            h={26}
            radius={6}
            role="client"
            label={copy.client(client + 1)}
            fontSize={9}
          />
        </g>
      ))}
      {BACKENDS.map((backend) => {
        const conns = isPinned ? pinnedCount(backend) : 0;
        return (
          <Lane
            key={backend}
            points={backendPath(backend)}
            tone={conns > 0 || !isPinned ? "on" : "idle"}
            weight={isPinned ? 0.8 + conns * 1.4 : 1.2}
            arrow={false}
          />
        );
      })}
      <Node
        x={LB.x}
        y={LB.y}
        w={LB.w}
        h={LB.h}
        radius={8}
        role="gate"
        label={copy.lb[params.mode]}
        fontSize={13}
      />
      <Label x={LB.x} y={LB.y + LB.h / 2 + 13} size={9} mono>
        {copy.lbSub[params.mode]}
      </Label>
      {BACKENDS.map((backend) => {
        const y = BACKEND_Y[backend];
        const count = tally.counts[backend];
        const failed = tally.failedBy[backend];
        const width = (count / Math.max(1, total)) * BAR.w * 2;
        const failedWidth = (failed / Math.max(1, total)) * BAR.w * 2;
        return (
          <g key={backend}>
            <Node
              x={BACKEND_X}
              y={y}
              w={34}
              h={30}
              radius={6}
              role="service"
              label={backend}
              fontSize={12}
              tone={params.failing === backend ? "fail" : undefined}
            />
            <rect x={BAR.x} y={y - BAR.h - 2} width={BAR.w} height={BAR.h} rx={2} fill={GRID} />
            <rect
              x={BAR.x}
              y={y - BAR.h - 2}
              width={Math.min(BAR.w, width)}
              height={BAR.h}
              rx={2}
              fill={toneColor("on")}
            />
            {failedWidth > 0 ? (
              <rect
                x={BAR.x}
                y={y - BAR.h - 2}
                width={Math.min(BAR.w, failedWidth)}
                height={BAR.h}
                rx={2}
                fill={toneColor("fail")}
              />
            ) : null}
            <Label
              x={BAR.x}
              y={y + 10}
              anchor="start"
              size={9.5}
              mono
              tone={failed > 0 ? "fail" : "on"}
            >
              {copy.count(count, failed)}
            </Label>
            {isPinned ? (
              <Label x={BAR.x + BAR.w} y={y + 10} anchor="end" size={9} mono>
                {copy.conns(pinnedCount(backend))}
              </Label>
            ) : null}
          </g>
        );
      })}
      {run.requests.map((request) => {
        const leg = legAt(request, time);
        if (!leg) return null;
        if (leg.kind === "toLb")
          return <Packet key={request.id} points={clientPath(request.client)} t={leg.t} r={3.6} />;
        return (
          <Packet
            key={request.id}
            points={backendPath(leg.backend)}
            t={leg.t}
            r={3.6}
            tone={leg.ok ? "on" : "fail"}
            mark={leg.ok ? undefined : "x"}
          />
        );
      })}
      {ended ? (
        <Label
          x={WIDTH - 10}
          y={HEIGHT - 10}
          anchor="end"
          size={12}
          weight={700}
          tone={tally.failed > 0 ? "fail" : "on"}
        >
          {copy.outcome(busiest, tally.failed)}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={HEIGHT - 10} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      )}
    </Diagram>
  );
}
