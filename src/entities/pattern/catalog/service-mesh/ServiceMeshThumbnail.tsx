import { COPY } from "@/entities/pattern/catalog/service-mesh/copy";
import {
  SCENES,
  simulate,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/service-mesh/simulation";
import {
  attemptsDone,
  momentAt,
  stepMsOf,
  stepsOf,
} from "@/entities/pattern/catalog/service-mesh/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card runs the model once. */
const RUN = simulate(SCENES[THUMBNAIL_SCENE]);
const LENGTH = stepsOf(RUN) * stepMsOf(RUN);
const HOLD_MS = 1_400;
const BOXES = [
  { x: 6, w: 34, role: "client", text: "app" },
  { x: 46, w: 34, role: "gate", text: "proxy" },
  { x: 96, w: 34, role: "gate", text: "proxy" },
  { x: 136, w: 34, role: "service", text: "back" },
] as const;
const Y = 34;
const PATH: Point[] = [
  [23, Y - 5],
  [153, Y - 5],
];

/**
 * The card loop: front calls back through two sidecars. back answers 503 now and then; the
 * sidecar sends the attempt again, and the app's failure count stays at 0.
 */
export function ServiceMeshThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + HOLD_MS, LENGTH);
  const moment = momentAt(RUN, Math.min(time, LENGTH));
  const done = attemptsDone(RUN, moment.done);
  const attempt = moment.current ? RUN.attempts[moment.current.step] : undefined;
  const t = moment.current?.t ?? 0;
  const appFailed = RUN.attempts
    .slice(0, done)
    .filter((item) => item.last && item.callStatus !== 200).length;
  const failedAtBack = RUN.attempts.slice(0, done).filter((item) => item.status !== 200).length;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {[
            [2, 82],
            [92, 172],
          ].map(([left, right]) => (
            <rect
              key={left}
              x={left}
              y={Y - 10}
              width={(right ?? 0) - (left ?? 0)}
              height={46}
              rx={6}
              fill="none"
              stroke={INK}
              strokeWidth={0.7}
              strokeDasharray="3 2"
            />
          ))}
          <line
            x1={80}
            y1={Y + 13}
            x2={96}
            y2={Y + 13}
            stroke={toneColor("probe")}
            strokeWidth={1.6}
          />
          {BOXES.map((box) => (
            <g key={box.x}>
              <rect
                x={box.x}
                y={Y}
                width={box.w}
                height={26}
                rx={5}
                fill={ROLE_FILL[box.role]}
                stroke={INK}
                strokeWidth={0.8}
              />
              <Label x={box.x + box.w / 2} y={Y + 13} size={7.5} weight={600} tone="on">
                {box.text}
              </Label>
            </g>
          ))}
          {attempt && moment.current ? (
            <Packet
              points={t < 0.55 ? PATH : [...PATH].reverse()}
              t={t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45}
              tone={t >= 0.55 && attempt.status !== 200 ? "fail" : "on"}
              r={3}
            />
          ) : null}
          <Label x={8} y={92} anchor="start" size={8} mono tone={appFailed > 0 ? "fail" : "on"}>
            {`app 503: ${appFailed}`}
          </Label>
          <Label
            x={168}
            y={92}
            anchor="end"
            size={8}
            mono
            tone={failedAtBack > 0 ? "fail" : "idle"}
          >
            {`back 503: ${failedAtBack}`}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
