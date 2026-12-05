import { COPY } from "@/entities/pattern/catalog/paxos/copy";
import {
  answeredAt,
  SCENES,
  stepAt,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
  type NodeScene,
} from "@/entities/pattern/catalog/paxos/simulation";
import {
  acceptorX,
  answerFrom,
  answerTone,
  proposerX,
} from "@/entities/pattern/catalog/paxos/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, ROLE_FILL, STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCENE = SCENES[THUMBNAIL_SCENE] as NodeScene;
const PROPOSER_Y = 20;
const ACCEPTOR_Y = 68;

/**
 * The card loop: the recorded repropose case. P1's accept for A reaches a1 and a2 only; P2
 * prepares with a2 and a3, hears 1.1=A from a2 and has them accept A instead of its own B.
 */
export function PaxosThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const count = SCENE.frames.length;
  const frame = SCENE.frames[stepAt(count, elapsed, THUMBNAIL_SCENARIO.frameMs)]!;
  const answered = answeredAt(count, elapsed, THUMBNAIL_SCENARIO.frameMs);
  const request = frame.request;
  const ax = (index: number) => acceptorX(index, 34, 142);
  const px = (id: "P1" | "P2") => proposerX(id, 2, 88, 84);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {request?.answers.map(({ to, answer }) => {
            const index = frame.acceptors.findIndex((a) => a.id === to);
            const tone = answered ? answerTone(answer) : "on";
            return (
              <line
                key={to}
                x1={px(request.from)}
                y1={PROPOSER_Y + 9}
                x2={ax(index)}
                y2={ACCEPTOR_Y - 15}
                stroke={answered ? toneColor(tone) : WIRE}
                strokeWidth={0.9}
              />
            );
          })}
          {(["P1", "P2"] as const).map((id) => {
            const view = frame.proposers.find((p) => p.id === id);
            const x = px(id);
            return (
              <g key={id}>
                <rect
                  x={x - 26}
                  y={PROPOSER_Y - 9}
                  width={52}
                  height={18}
                  rx={4}
                  fill={view?.stopped ? GRID : ROLE_FILL.client}
                  stroke={view?.stopped ? FAINT : toneColor("on")}
                  strokeWidth={request?.from === id ? 1.3 : 0.8}
                  strokeDasharray={view?.stopped ? "3 2" : undefined}
                />
                <Label x={x} y={PROPOSER_Y} size={7.5} mono weight={650}>
                  {view?.ballot ? `${id} ${view.ballot} ${view.value ?? ""}`.trim() : id}
                </Label>
              </g>
            );
          })}
          {frame.acceptors.map((acceptor, index) => {
            const answer = answerFrom(frame, acceptor.id);
            const tone = answer && answered ? answerTone(answer) : undefined;
            return (
              <g key={acceptor.id}>
                <rect
                  x={ax(index) - 22}
                  y={ACCEPTOR_Y - 15}
                  width={44}
                  height={30}
                  rx={5}
                  fill={tone === "fail" || tone === "probe" ? STATE[tone].soft : ROLE_FILL.store}
                  stroke={toneColor(tone ?? "on")}
                  strokeWidth={0.9}
                />
                <Label x={ax(index)} y={ACCEPTOR_Y - 7} size={6.5} mono>
                  {acceptor.id}
                </Label>
                <Label
                  x={ax(index)}
                  y={ACCEPTOR_Y + 6}
                  size={8.5}
                  mono
                  weight={700}
                  tone={acceptor.accepted ? "probe" : "idle"}
                >
                  {acceptor.accepted ?? "-"}
                </Label>
              </g>
            );
          })}
          {frame.decision && answered ? (
            <Label x={88} y={100} size={7.5} weight={650} tone="probe">
              {copy.decision(frame.decision.value, frame.decision.own)}
            </Label>
          ) : request ? (
            <Label x={88} y={100} size={7.5} mono weight={650}>
              {`${request.from} ${request.phase} ${request.ballot}${request.value ? ` ${request.value}` : ""}`}
            </Label>
          ) : frame.chosen ? (
            <Label x={88} y={100} size={7.5} weight={650} tone="probe">
              {copy.chosen(frame.chosen)}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
