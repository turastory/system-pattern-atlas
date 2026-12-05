import { COPY } from "@/entities/pattern/catalog/raft/copy";
import {
  playMs,
  SCENE_TIMING,
  SCENES,
  stepAt,
  type Frame,
  type MemberView,
  type NodeScene,
  type SceneId,
  type TimingScene,
} from "@/entities/pattern/catalog/raft/simulation";
import {
  isFaded,
  memberX,
  outcomeTone,
  roleTone,
  timeoutBand,
  timeX,
} from "@/entities/pattern/catalog/raft/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, PAPER, ROLE_FILL, STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 238;
const MEMBER_Y = 92;
const MEMBER_H = 64;
const LOG_Y = 146;
const CELL_W = 24;
const CELL_H = 18;
const CAPTION_Y = 200;
const FOOT_Y = 228;

type Copy = (typeof COPY)["ko" | "en"];

/** One chapter's scene: a recorded case step by step, or the election times of the timing runs. */
export function RaftScene({ scene: id }: { readonly scene: SceneId }) {
  const scene = SCENES[id];
  return scene.kind === "nodes" ? <NodesScene scene={scene} /> : <TimingView scene={scene} />;
}

/** Text of a frame's caption in the page language. */
export function captionText(frame: Frame, copy: Copy): string {
  const write = (copy.caption as Record<string, (a: Record<string, string | number>) => string>)[
    frame.caption.id
  ];
  return write ? write(frame.caption.args ?? {}) : frame.caption.id;
}

function MemberBox({
  view,
  x,
  width,
  copy,
}: {
  readonly view: MemberView;
  readonly x: number;
  readonly width: number;
  readonly copy: Copy;
}) {
  const faded = isFaded(view);
  const tone = roleTone(view.role);
  const fill = faded
    ? GRID
    : view.role === "leader"
      ? STATE.probe.soft
      : view.role === "candidate"
        ? STATE.block.soft
        : ROLE_FILL.store;
  const label = faded ? copy.state[view.state] : copy.role[view.role];
  return (
    <g opacity={faded ? 0.75 : 1}>
      <rect
        x={x - width / 2}
        y={MEMBER_Y - MEMBER_H / 2}
        width={width}
        height={MEMBER_H}
        rx={8}
        fill={fill}
        stroke={faded ? FAINT : toneColor(tone)}
        strokeWidth={view.role === "leader" ? 2 : 1.2}
        strokeDasharray={faded ? "4 3" : undefined}
      />
      <Label x={x} y={MEMBER_Y - 20} size={10.5} mono weight={700}>
        {view.id}
      </Label>
      <Label
        x={x}
        y={MEMBER_Y - 5}
        size={9.5}
        weight={650}
        tone={faded ? "idle" : tone === "on" ? "on" : tone}
      >
        {label || "-"}
      </Label>
      <Label x={x} y={MEMBER_Y + 10} size={9.5} mono tone={view.term ? "on" : "idle"}>
        {view.term ? copy.term(view.term) : "-"}
      </Label>
      <Label x={x} y={MEMBER_Y + 23} size={9.5} mono tone={view.index ? "on" : "idle"}>
        {view.index ? copy.index(view.index) : "-"}
      </Label>
    </g>
  );
}

function LogStrip({ view, x }: { readonly view: MemberView; readonly x: number }) {
  const cells = view.log ?? [];
  const x0 = x - (cells.length * CELL_W) / 2;
  return (
    <g>
      {cells.map((cell, index) => {
        const lost = !cell.committed;
        return (
          <g key={`${cell.index}-${cell.term}`}>
            <rect
              x={x0 + index * CELL_W + 1}
              y={LOG_Y}
              width={CELL_W - 2}
              height={CELL_H}
              rx={3}
              fill={lost ? STATE.block.soft : PAPER}
              stroke={lost ? STATE.block.strong : FAINT}
              strokeWidth={1}
              strokeDasharray={lost ? "3 2" : undefined}
            />
            <Label
              x={x0 + index * CELL_W + CELL_W / 2}
              y={LOG_Y + CELL_H / 2}
              size={9}
              mono
              weight={650}
              tone={lost ? "block" : "on"}
            >
              {`t${cell.term}`}
            </Label>
            <Label
              x={x0 + index * CELL_W + CELL_W / 2}
              y={LOG_Y + CELL_H + 8}
              size={7.5}
              mono
              tone="idle"
            >
              {cell.index}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

function NodesScene({ scene }: { readonly scene: NodeScene }) {
  const copy = COPY[useLocale()];
  const count = scene.frames.length;
  const play = playMs(count);
  const elapsed = useLoopTime(play + SCENE_TIMING.holdMs, play + 1);
  const frame = scene.frames[stepAt(count, elapsed)]!;
  const ended = elapsed >= play;
  const members = frame.members;
  const four = members.length > 3;
  const width = four ? 70 : 86;
  const x = (index: number) => memberX(index, members.length, four ? 48 : 70, four ? 304 : 282);
  const xOf = (id: string) => x(members.findIndex((m) => m.id === id));
  const message = frame.message;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header[scene.id]}
      </Label>

      {message
        ? message.to.map((to) => {
            const from = xOf(message.from);
            const target = xOf(to);
            const lift = 26 + Math.abs(target - from) / 8;
            return (
              <path
                key={`msg-${to}`}
                d={`M ${from} ${MEMBER_Y - MEMBER_H / 2} Q ${(from + target) / 2} ${MEMBER_Y - MEMBER_H / 2 - lift} ${target} ${MEMBER_Y - MEMBER_H / 2}`}
                fill="none"
                stroke={toneColor(message.tone)}
                strokeWidth={1.5}
                strokeDasharray={message.tone === "on" ? "4 3" : undefined}
              />
            );
          })
        : null}

      {members.map((view, index) => (
        <g key={view.id}>
          <MemberBox view={view} x={x(index)} width={width} copy={copy} />
          {view.log ? <LogStrip view={view} x={x(index)} /> : null}
        </g>
      ))}

      {!ended ? (
        <Label
          x={WIDTH / 2}
          y={CAPTION_Y}
          size={10.5}
          weight={650}
          tone={frame.caption.tone ?? "on"}
        >
          {captionText(frame, copy)}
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

const AXIS_X0 = 64;
const AXIS_X1 = 340;
const AXIS_MAX = 6_000;
const ROW_Y = [62, 112, 162] as const;
const REVEAL_MS = 380;

/** Election times after a killed leader, one row per election-timeout setting. */
function TimingView({ scene }: { readonly scene: TimingScene }) {
  const copy = COPY[useLocale()];
  const dots = scene.rows.flatMap((row, rowIndex) =>
    row.ms.map((ms, trial) => ({ row: rowIndex, ms, trial })),
  );
  const play = dots.length * REVEAL_MS;
  const elapsed = useLoopTime(play + SCENE_TIMING.holdMs, play + 1);
  const shown = Math.min(dots.length, Math.floor(elapsed / REVEAL_MS) + 1);
  const ended = elapsed >= play;
  const tx = (ms: number) => timeX(ms, AXIS_MAX, AXIS_X0, AXIS_X1);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header[scene.id]}
      </Label>
      {scene.rows.map((row, rowIndex) => {
        const y = ROW_Y[rowIndex]!;
        const [low, high] = timeoutBand(row.election);
        return (
          <g key={row.election}>
            <rect
              x={tx(low)}
              y={y - 12}
              width={tx(high) - tx(low)}
              height={24}
              rx={3}
              fill={STATE.probe.soft}
            />
            <line x1={AXIS_X0} y1={y} x2={AXIS_X1} y2={y} stroke={GRID} strokeWidth={1} />
            <Label x={AXIS_X0 - 8} y={y} anchor="end" size={10} mono weight={650}>
              {copy.timing.row(row.election)}
            </Label>
          </g>
        );
      })}
      {dots.slice(0, shown).map((dot) => (
        <circle
          key={`${dot.row}-${dot.trial}`}
          cx={tx(dot.ms)}
          cy={ROW_Y[dot.row]!}
          r={4.5}
          fill={toneColor("on")}
          fillOpacity={0.8}
        />
      ))}
      {[0, 1000, 2000, 3000, 4000, 5000, 6000].map((ms) => (
        <g key={ms}>
          <line x1={tx(ms)} y1={182} x2={tx(ms)} y2={186} stroke={FAINT} strokeWidth={1} />
          <Label x={tx(ms)} y={194} size={9} mono tone="idle">
            {copy.timing.axis(ms)}
          </Label>
        </g>
      ))}
      <rect x={AXIS_X0} y={203} width={10} height={10} rx={2} fill={STATE.probe.soft} />
      <Label x={AXIS_X0 + 14} y={208} anchor="start" size={9.5}>
        {copy.timing.band}
      </Label>
      {ended ? (
        <Label x={WIDTH - 8} y={FOOT_Y} anchor="end" size={11.5} weight={700} tone="probe">
          {copy.outcome[scene.id]}
        </Label>
      ) : null}
    </Diagram>
  );
}
