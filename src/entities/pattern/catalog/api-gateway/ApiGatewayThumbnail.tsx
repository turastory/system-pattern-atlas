import { COPY } from "@/entities/pattern/catalog/api-gateway/copy";
import {
  receivedBy,
  SCENES,
  simulate,
  stoppedAtGateway,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/api-gateway/simulation";
import {
  momentAt,
  OUT_SHARE,
  legsOf,
  packetsAt,
  stepMsOf,
  type Anchors,
} from "@/entities/pattern/catalog/api-gateway/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, type Role } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card runs the model once. */
const RUN = simulate(SCENES[THUMBNAIL_SCENE]);
const LENGTH = RUN.hops.length * stepMsOf(RUN);
const HOLD_MS = 1_400;
const BOXES = [
  { x: 4, y: 36, w: 40, role: "client", text: "client" },
  { x: 66, y: 36, w: 46, role: "gate", text: "gateway" },
  { x: 132, y: 14, w: 40, role: "service", text: "orders" },
  { x: 132, y: 58, w: 40, role: "service", text: "users" },
] as const;
const ANCHORS: Anchors = {
  clientOut: [44, 47],
  gatewayIn: [66, 47],
  gatewayOut: [112, 47],
  gatewayDown: [89, 58],
  homeIn: [89, 58],
  homeOut: [112, 47],
  orders: [132, 25],
  users: [132, 69],
};

/**
 * The card loop: six requests reach the gateway. Two without a valid token get 401 from the
 * gateway itself; the rest go to orders or users by path.
 */
export function ApiGatewayThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + HOLD_MS, LENGTH);
  const moment = momentAt(RUN, Math.min(time, LENGTH));
  const hop = moment.current ? RUN.hops[moment.current.step] : undefined;
  const t = moment.current?.t ?? 0;
  const back = t >= OUT_SHARE;
  const share = back ? 1 - (t - OUT_SHARE) / (1 - OUT_SHARE) : t / OUT_SHARE;
  const packets = hop ? packetsAt(legsOf(hop, ANCHORS, true), Math.min(share, 0.999)) : [];
  const received = receivedBy(RUN, moment.done);
  const stopped = stoppedAtGateway(RUN, 401, moment.done);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane
            points={[
              [44, 47],
              [66, 47],
            ]}
            weight={0.8}
            arrow={false}
          />
          {(["orders", "users"] as const).map((id) => (
            <Lane key={id} points={[[112, 47], ANCHORS[id]]} weight={0.8} arrow={false} />
          ))}
          {BOXES.map((box) => (
            <g key={box.text}>
              <rect
                x={box.x}
                y={box.y}
                width={box.w}
                height={22}
                rx={5}
                fill={ROLE_FILL[box.role as Role]}
                stroke={INK}
                strokeWidth={0.8}
              />
              <Label x={box.x + box.w / 2} y={box.y + 11} size={7} weight={600} tone="on">
                {box.text}
              </Label>
            </g>
          ))}
          {packets.map(({ leg, t: local }) => (
            <Packet
              key={leg.join(" ")}
              points={leg}
              t={local}
              tone={back && hop?.status !== 200 ? "fail" : "on"}
              r={3}
            />
          ))}
          <Label x={6} y={100} anchor="start" size={8} mono tone={stopped > 0 ? "fail" : "idle"}>
            {`401: ${stopped}`}
          </Label>
          <Label x={170} y={100} anchor="end" size={8} mono tone="on">
            {`svc: ${received.orders + received.users}`}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
