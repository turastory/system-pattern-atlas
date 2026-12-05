import { COPY } from "@/entities/pattern/catalog/raft/copy";
import { captionText } from "@/entities/pattern/catalog/raft/RaftScene";
import {
  SCENES,
  stepAt,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
  type NodeScene,
} from "@/entities/pattern/catalog/raft/simulation";
import { isFaded, memberX, roleTone } from "@/entities/pattern/catalog/raft/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, ROLE_FILL, STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCENE = SCENES[THUMBNAIL_SCENE] as NodeScene;
const MEMBER_Y = 56;

/**
 * The card loop: the recorded election. e2 leads term 2 and sends heartbeats; it is killed,
 * e3's election timeout runs out, and e3 leads term 3 about a second after the kill.
 */
export function RaftThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const frame = SCENE.frames[stepAt(SCENE.frames.length, elapsed, THUMBNAIL_SCENARIO.frameMs)]!;
  const x = (index: number) => memberX(index, frame.members.length, 34, 142);
  const xOf = (id: string) => x(frame.members.findIndex((m) => m.id === id));
  const message = frame.message;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {message?.to.map((to) => {
            const from = xOf(message.from);
            const target = xOf(to);
            return (
              <path
                key={to}
                d={`M ${from} ${MEMBER_Y - 18} Q ${(from + target) / 2} ${MEMBER_Y - 40} ${target} ${MEMBER_Y - 18}`}
                fill="none"
                stroke={toneColor(message.tone)}
                strokeWidth={1}
              />
            );
          })}
          {frame.members.map((view, index) => {
            const faded = isFaded(view);
            const tone = roleTone(view.role);
            return (
              <g key={view.id} opacity={faded ? 0.75 : 1}>
                <rect
                  x={x(index) - 24}
                  y={MEMBER_Y - 18}
                  width={48}
                  height={36}
                  rx={5}
                  fill={
                    faded
                      ? GRID
                      : view.role === "leader"
                        ? STATE.probe.soft
                        : view.role === "candidate"
                          ? STATE.block.soft
                          : ROLE_FILL.store
                  }
                  stroke={faded ? FAINT : toneColor(tone)}
                  strokeWidth={view.role === "leader" ? 1.4 : 0.9}
                  strokeDasharray={faded ? "3 2" : undefined}
                />
                <Label x={x(index)} y={MEMBER_Y - 8} size={7.5} mono weight={700}>
                  {view.id}
                </Label>
                <Label x={x(index)} y={MEMBER_Y + 7} size={7} mono tone={faded ? "idle" : "on"}>
                  {faded ? copy.state[view.state] : copy.term(view.term ?? 0)}
                </Label>
              </g>
            );
          })}
          <Label x={88} y={100} size={7} weight={650} tone={frame.caption.tone ?? "on"}>
            {captionText(frame, copy)}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
