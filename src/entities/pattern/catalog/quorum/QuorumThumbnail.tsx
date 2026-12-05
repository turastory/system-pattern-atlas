import { COPY } from "@/entities/pattern/catalog/quorum/copy";
import {
  answeredAt,
  SCENES,
  shortAnswer,
  stepAt,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
  type NodeScene,
} from "@/entities/pattern/catalog/quorum/simulation";
import { nodeTone, nodeX } from "@/entities/pattern/catalog/quorum/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, ROLE_FILL, STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCENE = SCENES[THUMBNAIL_SCENE] as NodeScene;
const NODE_Y = 40;
const CLIENT_Y = 84;

/**
 * The card loop: the recorded Cassandra run. v2 is written at QUORUM while c3 is down; with c3
 * back and c2 down, a QUORUM read through c3 meets c1 and returns v2.
 */
export function QuorumThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const count = SCENE.frames.length;
  const frame = SCENE.frames[stepAt(count, elapsed, THUMBNAIL_SCENARIO.playMs)]!;
  const answered = answeredAt(count, elapsed, THUMBNAIL_SCENARIO.playMs);
  const request = frame.request;
  const xs = frame.nodes.map((_, index) => nodeX(index, frame.nodes.length, 34, 142));
  const xOf = (id: string) => xs[frame.nodes.findIndex((node) => node.id === id)]!;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {request?.touches.map((target) => (
            <line
              key={target}
              x1={88}
              y1={CLIENT_Y - 6}
              x2={xOf(target)}
              y2={NODE_Y + 14}
              stroke={toneColor(answered && request.tone !== "on" ? request.tone : "on")}
              strokeWidth={0.9}
            />
          ))}
          {frame.nodes.map((node, index) => {
            const tone = nodeTone(node, request, answered);
            return (
              <g key={node.id}>
                <rect
                  x={xs[index]! - 21}
                  y={NODE_Y - 14}
                  width={42}
                  height={28}
                  rx={5}
                  fill={tone === "idle" ? GRID : tone === "on" ? ROLE_FILL.store : STATE[tone].soft}
                  stroke={tone === "idle" ? FAINT : toneColor(tone)}
                  strokeWidth={0.9}
                  strokeDasharray={node.state === "down" ? "3 2" : undefined}
                />
                <Label x={xs[index]!} y={NODE_Y - 6} size={6.5} mono>
                  {node.id}
                </Label>
                <Label
                  x={xs[index]!}
                  y={NODE_Y + 6}
                  size={9}
                  mono
                  weight={700}
                  tone={tone === "idle" ? "idle" : "on"}
                >
                  {node.value ?? "-"}
                </Label>
              </g>
            );
          })}
          <rect
            x={70}
            y={CLIENT_Y - 6}
            width={36}
            height={12}
            rx={3}
            fill={ROLE_FILL.client}
            stroke={FAINT}
            strokeWidth={0.8}
          />
          {request ? (
            <Label
              x={88}
              y={CLIENT_Y + 16}
              size={7.5}
              mono
              weight={650}
              tone={answered && request.tone !== "on" ? request.tone : "on"}
            >
              {answered ? `${request.label}: ${shortAnswer(request.answer)}` : request.label}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
