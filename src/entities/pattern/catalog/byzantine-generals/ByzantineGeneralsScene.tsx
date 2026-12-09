import { COPY } from "@/entities/pattern/catalog/byzantine-generals/copy";
import { RECORDED } from "@/entities/pattern/catalog/byzantine-generals/recordedRuns";
import {
  consistent,
  om1Run,
  shownAt,
  signedRun,
  type Run,
  type SceneId,
} from "@/entities/pattern/catalog/byzantine-generals/simulation";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, PAPER, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_200;
const THREE = om1Run(3, 2);
const FOUR = om1Run(4, 3);
const SIGNED = signedRun();

type Copy = (typeof COPY)[keyof typeof COPY];
interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

/** One chapter's scene, looping with no controls. */
export function ByzantineGeneralsScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "three":
      return <GeneralsScene {...props} run={THREE} tally={RECORDED.om1[0]} />;
    case "rules":
      return <RulesScene {...props} />;
    case "four":
      return <GeneralsScene {...props} run={FOUR} tally={RECORDED.om1[1]} />;
    case "messages":
      return <MessagesScene {...props} />;
    case "signed":
      return <GeneralsScene {...props} run={SIGNED} tally={RECORDED.sm1[0]} signed />;
    case "comet":
      return <CometScene {...props} />;
  }
}

const NODE_GAP = 17;
const LABEL_SIZE = 8;

interface Point {
  readonly x: number;
  readonly y: number;
}

/** The point `gap` away from `from` in the direction of `to`, so a path starts at a node's rim. */
function toward(from: Point, to: Point, gap: number): Point {
  const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return { x: from.x + ((to.x - from.x) * gap) / len, y: from.y + ((to.y - from.y) * gap) / len };
}

/**
 * The baseline position of a message label next to the middle of a quadratic path: pushed along
 * the normal by the label's half extent, outward from the centre for the commander's messages and
 * to the bulge side for relays.
 */
function labelBeside(a: Point, c: Point, b: Point, text: string, bend: number): Point {
  const mid = { x: (a.x + 2 * c.x + b.x) / 4, y: (a.y + 2 * c.y + b.y) / 4 };
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  let nx = -(b.y - a.y) / len;
  let ny = (b.x - a.x) / len;
  const flip = bend !== 0 ? Math.sign(ny) !== Math.sign(bend) : nx * (mid.x - WIDTH / 2) < 0;
  if (flip || (bend === 0 && mid.x === WIDTH / 2 && nx < 0)) {
    nx = -nx;
    ny = -ny;
  }
  const width = [...text].reduce(
    (sum, ch) => sum + (ch.charCodeAt(0) > 0x1100 ? LABEL_SIZE : LABEL_SIZE * 0.6),
    0,
  );
  const half = { w: width / 2, h: LABEL_SIZE * 0.75 };
  const d = Math.abs(nx) * half.w + Math.abs(ny) * half.h + 4;
  return { x: mid.x + nx * d, y: mid.y + ny * d + LABEL_SIZE * 0.35 };
}

/* ---------- Chapters 1, 3 and 5: one run of OM(1) or SM(1) ---------- */

function positions(n: number): { x: number; y: number }[] {
  const lieutenants = n - 1;
  const gap = 260 / lieutenants;
  return [
    { x: WIDTH / 2, y: 44 },
    ...Array.from({ length: lieutenants }, (_, i) => ({ x: 46 + gap / 2 + i * gap, y: 132 })),
  ];
}

function GeneralsScene({
  copy,
  share,
  ended,
  run,
  tally,
  signed = false,
}: SceneProps & {
  readonly run: Run;
  readonly tally: { readonly strategies: number; readonly broken: number } | undefined;
  readonly signed?: boolean;
}) {
  const pos = positions(run.n);
  const shown = ended ? run.sent.length : shownAt(run, share);
  const sent = run.sent.slice(0, shown);
  const round2 = sent.some((s) => s.round === 2);
  const ok = consistent(run);
  return (
    <Diagram width={WIDTH} height={230} title={copy.title}>
      <Label x={10} y={14} anchor="start" size={9} tone="idle">
        {round2 ? (signed ? copy.signedRound2 : copy.round2) : copy.round1}
      </Label>
      {sent.map((s, i) => {
        const a = pos[s.from];
        const b = pos[s.to];
        if (!a || !b) return null;
        const bend = s.round === 2 ? (s.from < s.to ? -14 : 14) : 0;
        const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 2 * bend };
        const start = toward(a, c, NODE_GAP);
        const end = toward(b, c, NODE_GAP);
        const label = copy.order[s.order];
        const at = labelBeside(start, c, end, label, bend);
        const tone: Tone = s.order === "attack" ? "on" : "fail";
        return (
          <g key={i}>
            <path
              d={`M ${start.x} ${start.y} Q ${c.x} ${c.y} ${end.x} ${end.y}`}
              fill="none"
              stroke={s.lie ? toneColor("fail") : GRID}
              strokeWidth={s.lie ? 1.8 : 1.4}
              strokeDasharray={s.round === 2 ? "4 3" : undefined}
            />
            {s.round === 1 || run.n === 3 ? (
              <Label x={at.x} y={at.y} size={LABEL_SIZE} weight={700} tone={tone}>
                {label}
              </Label>
            ) : null}
          </g>
        );
      })}
      {pos.map((p, i) => {
        const traitor = i === run.traitor;
        const obeys = run.obeys.get(i);
        const wrong = !traitor && i > 0 && run.traitor !== 0 && obeys !== run.order;
        return (
          <g key={i}>
            <circle
              cx={p.x}
              cy={p.y}
              r={14}
              fill={PAPER}
              stroke={traitor ? toneColor("fail") : INK}
              strokeWidth={traitor ? 2.5 : 1.5}
            />
            <Label x={p.x} y={p.y + 4} size={10} weight={700} tone={traitor ? "fail" : "on"}>
              {i === 0 ? "C" : `L${i}`}
            </Label>
            <Label
              x={i === 0 ? p.x + 20 : p.x}
              y={i === 0 ? p.y + 3 : p.y + 27}
              anchor={i === 0 ? "start" : "middle"}
              size={8.5}
              tone={traitor ? "fail" : "idle"}
            >
              {traitor ? copy.traitor : i === 0 ? copy.commander : copy.lieutenant(i)}
            </Label>
            {ended && i > 0 && !traitor && obeys ? (
              <Label x={p.x} y={p.y + 40} size={9} weight={700} tone={wrong ? "fail" : "on"}>
                {copy.obeys(copy.order[obeys])}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <>
          <Label x={WIDTH / 2} y={200} size={9.5} weight={700} tone={ok ? "on" : "fail"}>
            {ok ? copy.consistent : copy.ic2Broken}
          </Label>
          <Label x={WIDTH / 2} y={218} size={9} mono tone="idle">
            {copy.tally(tally?.strategies ?? 0, tally?.broken ?? 0)}
          </Label>
        </>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: every one-relay rule pair against one faulty general ---------- */

function RulesScene({ copy, share, ended }: SceneProps) {
  const { byzantine, crash } = RECORDED.oneRound;
  const rows = [
    { label: copy.byzantineFault, passing: byzantine.passing, tone: "fail" as Tone },
    { label: copy.crashFault, passing: crash.passing, tone: "on" as Tone },
  ];
  const shown = ended ? rows.length : Math.floor(share * 1.3 * rows.length);
  return (
    <Diagram width={WIDTH} height={124} title={copy.title}>
      <Label x={10} y={14} anchor="start" size={9} tone="idle">
        {copy.rulesTitle}
      </Label>
      {rows.slice(0, shown).map((row, i) => {
        const y = 48 + i * 36;
        return (
          <g key={row.label}>
            <Label x={10} y={y} anchor="start" size={9.5} weight={700} tone="on">
              {row.label}
            </Label>
            <Label x={WIDTH - 10} y={y} anchor="end" size={10} mono weight={700} tone={row.tone}>
              {copy.pass(row.passing)}
            </Label>
            <line x1={10} y1={y + 12} x2={WIDTH - 10} y2={y + 12} stroke={GRID} />
          </g>
        );
      })}
    </Diagram>
  );
}

/* ---------- Chapter 4: how the message count grows ---------- */

function MessagesScene({ copy, share, ended }: SceneProps) {
  const rows = RECORDED.messages;
  const top = Math.log10(Math.max(...rows.map((r) => r.measured)));
  const grow = ended ? 1 : Math.min(1, share * 1.2);
  return (
    <Diagram width={WIDTH} height={140} title={copy.title}>
      <Label x={10} y={14} anchor="start" size={9} tone="idle">
        {copy.messagesTitle}
      </Label>
      {rows.map((row, i) => {
        const y = 42 + i * 32;
        const w = (Math.log10(row.measured) / top) * 150 * grow;
        return (
          <g key={row.m}>
            <Label x={10} y={y + 4} anchor="start" size={9} weight={700} tone="on">
              {copy.om(row.m, row.n)}
            </Label>
            <rect
              x={110}
              y={y - 6}
              width={w}
              height={12}
              rx={2}
              fill={toneColor("on")}
              fillOpacity={0.5}
            />
            <Label x={266} y={y - 1} anchor="start" size={9.5} mono weight={700} tone="on">
              {row.measured.toLocaleString("en-US")}
            </Label>
            <Label x={266} y={y + 10} anchor="start" size={8} mono tone="idle">
              {copy.lastRound(row.lastRound.toLocaleString("en-US"))}
            </Label>
          </g>
        );
      })}
    </Diagram>
  );
}

/* ---------- Chapter 6: CometBFT tallies voting power ---------- */

function CometScene({ copy, share, ended }: SceneProps) {
  const c = RECORDED.comet;
  const shown = ended
    ? c.prevotes.length
    : Math.min(c.prevotes.length, Math.floor(share * 1.15 * (c.prevotes.length + 1)));
  const barX = 120;
  const barW = 200;
  const lineX = barX + (c.neededOver / c.totalPower) * barW;
  return (
    <Diagram width={WIDTH} height={176} title={copy.title}>
      <Label x={10} y={14} anchor="start" size={9} tone="idle">
        {copy.cometTitle}
      </Label>
      <line
        x1={lineX}
        y1={24}
        x2={lineX}
        y2={140}
        stroke={toneColor("block")}
        strokeDasharray="3 3"
      />
      <Label x={lineX} y={152} size={8} tone="block">
        {copy.needed(c.neededOver)}
      </Label>
      {c.prevotes.slice(0, shown).map((row, i) => {
        const y = 38 + i * 26;
        return (
          <g key={row.power}>
            <Label x={10} y={y + 4} anchor="start" size={9} weight={700} tone="on">
              {copy.prevotes(i + 1)}
            </Label>
            <rect x={barX} y={y - 6} width={barW} height={12} rx={2} fill="none" stroke={GRID} />
            <rect
              x={barX}
              y={y - 6}
              width={(row.power / c.totalPower) * barW}
              height={12}
              rx={2}
              fill={toneColor(row.majority ? "on" : "idle")}
              fillOpacity={0.5}
            />
            <Label x={barX - 6} y={y + 4} anchor="end" size={8.5} mono tone="idle">
              {copy.power(row.power, c.totalPower)}
            </Label>
            <Label
              x={WIDTH - 4}
              y={y + 4}
              anchor="end"
              size={8}
              weight={700}
              tone={row.majority ? "on" : "idle"}
            >
              {row.majority ? "+2/3" : ""}
            </Label>
          </g>
        );
      })}
      {ended ? (
        <Label x={10} y={168} anchor="start" size={8.5} tone="fail">
          {copy.equivocation}
        </Label>
      ) : null}
    </Diagram>
  );
}
