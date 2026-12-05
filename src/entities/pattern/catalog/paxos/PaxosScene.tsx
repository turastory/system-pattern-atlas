import { COPY } from "@/entities/pattern/catalog/paxos/copy";
import {
  answeredAt,
  playMs,
  SCENE_TIMING,
  SCENES,
  stepAt,
  type CountScene,
  type Frame,
  type NodeScene,
  type ProposerId,
  type SceneId,
} from "@/entities/pattern/catalog/paxos/simulation";
import {
  acceptorX,
  answerFrom,
  answerTone,
  outcomeTone,
  proposerX,
} from "@/entities/pattern/catalog/paxos/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, PAPER, ROLE_FILL, STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 238;
const PROPOSER_Y = 56;
const PROPOSER_W = 92;
const PROPOSER_H = 38;
const ACCEPTOR_Y = 142;
const ACCEPTOR_W = 90;
const ACCEPTOR_H = 52;
const REQUEST_Y = 196;
const STATUS_Y = 213;
const FOOT_Y = 230;

/** One chapter's scene: a recorded case step by step, or the request counts of the multi case. */
export function PaxosScene({ scene: id }: { readonly scene: SceneId }) {
  const scene = SCENES[id];
  return scene.kind === "nodes" ? <NodesScene scene={scene} /> : <CountView scene={scene} />;
}

/** Proposers that act anywhere in the scene, so a frame can draw one before it first acts. */
function proposersOf(scene: NodeScene): ProposerId[] {
  const ids = new Set(scene.frames.flatMap((frame) => frame.proposers.map((p) => p.id)));
  return (["P1", "P2"] as const).filter((id) => ids.has(id));
}

function statusText(frame: Frame, copy: (typeof COPY)["ko" | "en"]) {
  if (frame.blocked) return { text: copy.blocked, tone: "fail" as const };
  if (frame.decision)
    return {
      text: copy.decision(frame.decision.value, frame.decision.own),
      tone: frame.decision.value === frame.decision.own ? ("fail" as const) : ("probe" as const),
    };
  if (frame.chosen)
    return {
      text: copy.chosen(frame.chosen),
      tone: frame.chosen[0] === "none" ? ("block" as const) : ("probe" as const),
    };
  return undefined;
}

function NodesScene({ scene }: { readonly scene: NodeScene }) {
  const copy = COPY[useLocale()];
  const count = scene.frames.length;
  const play = playMs(count);
  const elapsed = useLoopTime(play + SCENE_TIMING.holdMs, play + 1);
  const frame = scene.frames[stepAt(count, elapsed)]!;
  const answered = answeredAt(count, elapsed);
  const ended = elapsed >= play;
  const ids = proposersOf(scene);
  const ax = (index: number) => acceptorX(index, 70, 282);
  const px = (id: ProposerId) => proposerX(id, ids.length, WIDTH / 2, 170);
  const request = frame.request;
  const status = statusText(frame, copy);
  const lead = frame.skipped ? `${copy.skipped(frame.skipped)} ` : "";
  const requestLine = request
    ? `${lead}${request.from} ${request.phase} ${request.ballot}${request.value ? ` ${request.value}` : ""}`
    : frame.event
      ? `${lead}${copy.event(frame.event.node, frame.event.verb)}`
      : lead.trim();

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header[scene.id]}
      </Label>

      {request
        ? request.answers.map(({ to, answer }) => {
            const index = frame.acceptors.findIndex((a) => a.id === to);
            const tone = answered ? answerTone(answer) : "on";
            return (
              <line
                key={`wire-${to}`}
                x1={px(request.from)}
                y1={PROPOSER_Y + PROPOSER_H / 2}
                x2={ax(index)}
                y2={ACCEPTOR_Y - ACCEPTOR_H / 2 - 18}
                stroke={answered ? toneColor(tone) : WIRE}
                strokeWidth={answered && tone !== "idle" ? 1.5 : 1}
                strokeDasharray={answered && tone !== "idle" ? undefined : "3 2"}
              />
            );
          })
        : null}

      {ids.map((id) => {
        const view = frame.proposers.find((p) => p.id === id);
        const x = px(id);
        const active = request?.from === id;
        return (
          <g key={id} opacity={view?.stopped ? 0.7 : 1}>
            <rect
              x={x - PROPOSER_W / 2}
              y={PROPOSER_Y - PROPOSER_H / 2}
              width={PROPOSER_W}
              height={PROPOSER_H}
              rx={8}
              fill={view?.stopped ? GRID : ROLE_FILL.client}
              stroke={view?.stopped ? FAINT : toneColor("on")}
              strokeWidth={active ? 2 : 1.1}
              strokeDasharray={view?.stopped ? "4 3" : undefined}
            />
            <Label x={x} y={PROPOSER_Y - 8} size={10} mono weight={650}>
              {id}
            </Label>
            <Label
              x={x}
              y={PROPOSER_Y + 8}
              size={11.5}
              mono
              weight={700}
              tone={view?.ballot ? "on" : "idle"}
            >
              {view?.ballot ? `${view.ballot} ${view.value ?? ""}`.trim() : "-"}
            </Label>
            {view?.stopped ? (
              <Label x={x} y={PROPOSER_Y - PROPOSER_H / 2 - 8} size={9.5}>
                {copy.stopped}
              </Label>
            ) : null}
          </g>
        );
      })}

      {frame.acceptors.map((acceptor, index) => {
        const x = ax(index);
        const answer = answerFrom(frame, acceptor.id);
        const tone = answer && answered ? answerTone(answer) : undefined;
        const fill = !acceptor.up
          ? GRID
          : tone === "fail" || tone === "probe"
            ? STATE[tone].soft
            : ROLE_FILL.store;
        return (
          <g key={acceptor.id} opacity={acceptor.up ? 1 : 0.75}>
            <rect
              x={x - ACCEPTOR_W / 2}
              y={ACCEPTOR_Y - ACCEPTOR_H / 2}
              width={ACCEPTOR_W}
              height={ACCEPTOR_H}
              rx={8}
              fill={fill}
              stroke={acceptor.up ? toneColor(tone ?? "on") : FAINT}
              strokeWidth={1.2}
              strokeDasharray={acceptor.up ? undefined : "4 3"}
            />
            <Label x={x} y={ACCEPTOR_Y - 15} size={10} mono weight={650}>
              {acceptor.id}
            </Label>
            <Label x={x} y={ACCEPTOR_Y} size={9.5} mono tone={acceptor.promised ? "on" : "idle"}>
              {!acceptor.up
                ? copy.down
                : acceptor.restarted
                  ? copy.restarted
                  : acceptor.promised
                    ? copy.promised(acceptor.promised)
                    : "-"}
            </Label>
            <Label
              x={x}
              y={ACCEPTOR_Y + 15}
              size={12}
              mono
              weight={700}
              tone={acceptor.accepted ? "probe" : "idle"}
            >
              {acceptor.accepted ?? "-"}
            </Label>
            {answer && answered ? (
              <Label
                x={x}
                y={ACCEPTOR_Y - ACCEPTOR_H / 2 - 9}
                size={9.5}
                weight={650}
                tone={answerTone(answer)}
              >
                {copy.answer[answer]}
              </Label>
            ) : null}
          </g>
        );
      })}

      {requestLine ? (
        <Label x={WIDTH / 2} y={REQUEST_Y} size={10.5} mono weight={650}>
          {requestLine}
        </Label>
      ) : null}
      {status && (answered || !request) && !ended ? (
        <Label x={WIDTH / 2} y={STATUS_Y} size={10.5} weight={650} tone={status.tone}>
          {status.text}
        </Label>
      ) : null}
      {ended ? (
        <Label
          x={WIDTH - 8}
          y={FOOT_Y}
          anchor="end"
          size={11.5}
          weight={700}
          tone={outcomeTone(scene.id)}
        >
          {copy.outcome[scene.id]}
        </Label>
      ) : null}
    </Diagram>
  );
}

const ROW_Y = [86, 150] as const;
const BLOCK_X0 = 8;
const BLOCK_W = 17;
const BLOCK_GAP = 3;
const BLOCK_H = 22;
const REVEAL_MS = 450;

/** Round trips as blocks: one per phase per value, phase 1 grey and phase 2 blue. */
function CountView({ scene }: { readonly scene: CountScene }) {
  const copy = COPY[useLocale()];
  const basic = Array.from({ length: scene.values * 2 }, (_, index) => (index % 2 === 0 ? 1 : 2));
  const leader = [1, ...Array.from({ length: scene.values }, () => 2)];
  const play = basic.length * REVEAL_MS;
  const elapsed = useLoopTime(play + SCENE_TIMING.holdMs, play + 1);
  const shown = Math.min(basic.length, Math.floor(elapsed / REVEAL_MS) + 1);
  const ended = elapsed >= play;
  const rows = [
    { label: copy.count.basic, blocks: basic, requests: scene.basic },
    { label: copy.count.leader, blocks: leader, requests: scene.leader },
  ];

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header[scene.id]}
      </Label>
      {rows.map((row, rowIndex) => {
        const y = ROW_Y[rowIndex]!;
        const visible = Math.min(row.blocks.length, shown);
        const done = visible === row.blocks.length;
        return (
          <g key={row.label}>
            <Label x={8} y={y - 22} anchor="start" size={10.5} weight={650}>
              {row.label}
            </Label>
            {row.blocks.map((phase, index) => {
              const x = BLOCK_X0 + index * (BLOCK_W + BLOCK_GAP);
              const on = index < visible;
              return (
                <rect
                  key={index}
                  x={x}
                  y={y - BLOCK_H / 2}
                  width={BLOCK_W}
                  height={BLOCK_H}
                  rx={3}
                  fill={!on ? PAPER : phase === 1 ? GRID : STATE.probe.soft}
                  stroke={!on ? GRID : phase === 1 ? FAINT : STATE.probe.strong}
                  strokeWidth={1}
                />
              );
            })}
            {done ? (
              <Label x={WIDTH - 8} y={y} anchor="end" size={12} mono weight={700} tone="probe">
                {copy.count.requests(row.requests)}
              </Label>
            ) : null}
          </g>
        );
      })}
      <rect x={8} y={186} width={10} height={10} rx={2} fill={GRID} stroke={FAINT} />
      <Label x={22} y={191} anchor="start" size={9.5}>
        {copy.count.phase1}
      </Label>
      <rect
        x={80}
        y={186}
        width={10}
        height={10}
        rx={2}
        fill={STATE.probe.soft}
        stroke={STATE.probe.strong}
      />
      <Label x={94} y={191} anchor="start" size={9.5}>
        {copy.count.phase2}
      </Label>
      {ended ? (
        <Label x={WIDTH - 8} y={FOOT_Y} anchor="end" size={11.5} weight={700} tone="probe">
          {copy.outcome[scene.id]}
        </Label>
      ) : null}
    </Diagram>
  );
}
