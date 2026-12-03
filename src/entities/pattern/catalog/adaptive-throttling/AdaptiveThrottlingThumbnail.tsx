import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/adaptive-throttling/copy";
import {
  THUMBNAIL_SCENARIO,
  ThrottleRun,
} from "@/entities/pattern/catalog/adaptive-throttling/simulation";
import { dots } from "@/entities/pattern/catalog/adaptive-throttling/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const CY = 42;
const CLIENT = { x: 30, w: 38, h: 30 } as const;
const BACKEND = { x: 122, w: 40, h: 30 } as const;
const DROP_TO = 92;

/**
 * The card loop: the thumbnail scenario from simulation.ts through the same model. The client
 * with its reject probability, the requests it drops falling in amber, the backend's rejections
 * falling in amber and its accepts going on in ink. At 1 s the load jumps to 300/s: the backend
 * rejects most of it at first, then the client drops about half and the backend's rejections
 * thin out.
 */
export function AdaptiveThrottlingThumbnail() {
  const copy = COPY[useLocale()];
  const { base, periodMs, stillAtMs } = THUMBNAIL_SCENARIO;
  const time = useLoopTime(periodMs, stillAtMs);
  const [run] = useState(() => new ThrottleRun(base));
  const now = Math.min(time, base.runMs);
  const frame = run.at(now);
  const rejecting = frame.backendRejectRps > 0;
  const drop: Point[] = [
    [CLIENT.x, CY + CLIENT.h / 2 + 1],
    [CLIENT.x, DROP_TO],
  ];
  const accepted: Point[] = [
    [CLIENT.x + CLIENT.w / 2 + 2, CY],
    [BACKEND.x, CY],
    [170, CY],
  ];
  const rejected: Point[] = [
    [CLIENT.x + CLIENT.w / 2 + 2, CY],
    [BACKEND.x, CY],
    [BACKEND.x, DROP_TO],
  ];

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane
            points={[
              [CLIENT.x + CLIENT.w / 2 + 2, CY],
              [BACKEND.x - BACKEND.w / 2 - 3, CY],
            ]}
            tone="on"
            weight={1.2}
          />
          <Lane points={drop} tone={frame.localRejectRps > 0 ? "block" : "idle"} weight={1} />
          <Lane
            points={[
              [BACKEND.x, CY + BACKEND.h / 2 + 1],
              [BACKEND.x, DROP_TO],
            ]}
            tone={rejecting ? "block" : "idle"}
            weight={1}
          />
          {dots(run, now, 40).map((d) =>
            d.fate === "local" ? (
              <Packet key={d.id} points={drop} t={d.t} r={2} tone="block" />
            ) : d.fate === "accepted" ? (
              <Packet key={d.id} points={accepted} t={d.t} r={2} />
            ) : (
              <Packet key={d.id} points={rejected} t={d.t} r={2} tone="block" />
            ),
          )}
          <Node
            x={CLIENT.x}
            y={CY}
            w={CLIENT.w}
            h={CLIENT.h}
            radius={5}
            role="client"
            glyph="client"
            glyphScale={0.6}
          />
          <Node
            x={BACKEND.x}
            y={CY}
            w={BACKEND.w}
            h={BACKEND.h}
            radius={5}
            role="service"
            glyph="service"
            glyphScale={0.6}
            {...(rejecting ? { tone: "block" as const } : {})}
          />
          <Label x={CLIENT.x + 24} y={CY - 24} size={13} tone="on" weight={600} mono anchor="start">
            {copy.p(frame.p)}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
