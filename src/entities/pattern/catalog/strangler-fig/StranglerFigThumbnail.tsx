import { COPY } from "@/entities/pattern/catalog/strangler-fig/copy";
import {
  onNew,
  SCENES,
  simulate,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/strangler-fig/simulation";
import {
  legsOf,
  momentAt,
  OUT_SHARE,
  packetsAt,
  stepMsOf,
  type Anchors,
} from "@/entities/pattern/catalog/strangler-fig/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import { INK, ROLE_FILL } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card runs the model once. */
const RUN = simulate(SCENES[THUMBNAIL_SCENE]);
const LENGTH = RUN.served.length * stepMsOf(RUN);
const HOLD_MS = 1_400;
const BOXES = [
  { x: 4, y: 38, w: 38, role: "client", text: "client" },
  { x: 60, y: 38, w: 44, role: "gate", text: "facade" },
  { x: 126, y: 14, w: 46, role: "service", text: "legacy" },
  { x: 126, y: 62, w: 46, role: "worker", text: "modern" },
] as const;
const ANCHORS: Anchors = {
  clientOut: [42, 49],
  facadeIn: [60, 49],
  facadeOut: [104, 49],
  legacy: [126, 25],
  modern: [126, 73],
};

/**
 * The card loop: requests pass the facade to the legacy system; halfway the catalog endpoint
 * moves, and 4 of the next 10 requests go to the new system.
 */
export function StranglerFigThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + HOLD_MS, LENGTH);
  const moment = momentAt(RUN, Math.min(time, LENGTH));
  const item = moment.current ? RUN.served[moment.current.step] : undefined;
  const t = moment.current?.t ?? 0;
  const step = item?.step ?? RUN.served.at(-1)?.step ?? 0;
  const back = t >= OUT_SHARE;
  const share = back ? 1 - (t - OUT_SHARE) / (1 - OUT_SHARE) : t / OUT_SHARE;
  const packets = item ? packetsAt(legsOf(RUN, item, ANCHORS), Math.min(share, 0.999)) : [];
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane
            points={[
              [42, 49],
              [60, 49],
            ]}
            weight={0.8}
            arrow={false}
          />
          <Lane
            points={[
              [104, 49],
              [126, 25],
            ]}
            weight={0.8}
            arrow={false}
          />
          <Lane
            points={[
              [104, 49],
              [126, 73],
            ]}
            weight={0.8}
            arrow={false}
          />
          {BOXES.map((box) => (
            <g key={box.text}>
              <rect
                x={box.x}
                y={box.y}
                width={box.w}
                height={22}
                rx={5}
                fill={ROLE_FILL[box.role]}
                stroke={INK}
                strokeWidth={0.8}
              />
              <Label x={box.x + box.w / 2} y={box.y + 11} size={7} weight={600} tone="on">
                {box.text}
              </Label>
            </g>
          ))}
          {packets.map(({ leg, t: local }) => (
            <Packet key={leg.join(" ")} points={leg} t={local} tone="on" r={3} />
          ))}
          <Label x={6} y={102} anchor="start" size={8} mono tone={step > 0 ? "probe" : "idle"}>
            {copy.step(step)}
          </Label>
          <Label x={170} y={102} anchor="end" size={8} mono tone="on">
            {`new: ${onNew(RUN, moment.done)}/${moment.done}`}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
