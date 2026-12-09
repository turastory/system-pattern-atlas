import { COPY } from "@/entities/pattern/catalog/flp-impossibility/copy";
import { RECORDED } from "@/entities/pattern/catalog/flp-impossibility/recordedRuns";
import {
  adversaryFrames,
  frameAt,
  senders,
  timelyFrames,
  type SceneId,
} from "@/entities/pattern/catalog/flp-impossibility/simulation";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, PAPER, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import { coordinatorOf, type Config, type Event } from "@/snippets/flp-impossibility/consensus";

const WIDTH = 352;
const ADVERSARY = adversaryFrames();
const TIMELY = timelyFrames();
const LOOP_MS = 6_500;
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];
interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

/** One chapter's scene, looping with no controls. */
export function FlpImpossibilityScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "timely":
      return <RunScene {...props} run={TIMELY} mode="timely" />;
    case "valence":
      return <ValenceScene {...props} />;
    case "adversary":
      return <RunScene {...props} run={ADVERSARY} mode="adversary" />;
    case "explore":
      return <ExploreScene {...props} />;
    case "coin":
      return <CoinScene {...props} />;
    case "gst":
      return <GstScene {...props} />;
  }
}

/* ---------- Chapters 1 and 3: three processes, one step at a time ---------- */

const NODE_X = [66, 176, 286] as const;
const NODE_Y = 78;

function RunScene({
  copy,
  share,
  ended,
  run,
  mode,
}: SceneProps & {
  readonly run: { readonly events: Event[]; readonly configs: Config[] };
  readonly mode: "timely" | "adversary";
}) {
  const steps = run.events.length;
  const k = ended ? steps : frameAt(share, steps);
  const config = run.configs[k] ?? run.configs[0];
  const last = k > 0 ? run.events[k - 1] : undefined;
  const heard = last?.kind === "step" ? senders(last.from) : [];
  if (!config) return null;
  const done = config.procs.every((p) => p.decided === 0 || p.decided === 1);
  return (
    <Diagram width={WIDTH} height={172} title={copy.title}>
      <Label x={10} y={14} anchor="start" size={9} tone="idle">
        {mode === "timely" ? copy.allWait : `${copy.schedulerPicks}, ${copy.noCrash}`}
      </Label>
      <Label x={WIDTH - 10} y={14} anchor="end" size={9} mono tone="idle">
        {copy.step(k, steps)}
      </Label>
      {last?.kind === "step"
        ? heard.map((j) => (
            <line
              key={j}
              x1={NODE_X[j]}
              y1={NODE_Y}
              x2={NODE_X[last.proc]}
              y2={NODE_Y}
              stroke={toneColor("probe")}
              strokeWidth={2}
              strokeDasharray="4 3"
              transform={`translate(0 ${j < last.proc ? -14 : 14})`}
            />
          ))
        : null}
      {config.procs.map((p, i) => {
        const x = NODE_X[i] ?? 0;
        const decided = p.decided === 0 || p.decided === 1;
        const active = last?.kind === "step" && last.proc === i;
        const tone: Tone = decided ? "on" : "idle";
        return (
          <g key={i}>
            <circle
              cx={x}
              cy={NODE_Y}
              r={22}
              fill={PAPER}
              stroke={active ? toneColor("probe") : INK}
              strokeWidth={active ? 2.5 : 1.5}
            />
            <Label x={x} y={NODE_Y - 30} size={10} weight={700} tone="on">
              {copy.proc(i)}
            </Label>
            {coordinatorOf(p.round) === i ? (
              <Label x={x + 26} y={NODE_Y - 22} size={8} weight={700} tone="block">
                {copy.coordinator}
              </Label>
            ) : null}
            <Label x={x} y={NODE_Y + 4} size={11} mono weight={700} tone="on">
              {copy.x(p.x)}
            </Label>
            <Label x={x} y={NODE_Y + 38} size={8.5} tone="idle">
              {p.phase === 0 ? "" : copy.phase(p.round, p.phase)}
            </Label>
            <Label x={x} y={NODE_Y + 52} size={9} weight={700} tone={tone}>
              {decided ? copy.decided(p.decided) : copy.undecided}
            </Label>
          </g>
        );
      })}
      {mode === "adversary" ? (
        <Label x={WIDTH / 2} y={160} size={10} weight={700} tone="block">
          {copy.bivalent}
        </Label>
      ) : done ? (
        <Label x={WIDTH / 2} y={160} size={10} weight={700} tone="on">
          {copy.decided(config.procs[0]?.decided ?? 1)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: which inputs can still go either way ---------- */

const VALENCE_TONE: Record<number, Tone> = { 1: "idle", 2: "on", 3: "block" };

function ValenceScene({ copy, share, ended }: SceneProps) {
  const cells = RECORDED.initialValence;
  const shown = ended ? cells.length : Math.floor(share * 1.2 * cells.length);
  const label = (v: number) => (v === 1 ? copy.only0 : v === 2 ? copy.only1 : copy.both);
  return (
    <Diagram width={WIDTH} height={150} title={copy.title}>
      <Label x={10} y={14} anchor="start" size={9} tone="idle">
        {copy.valenceTitle}
      </Label>
      {cells.slice(0, shown).map(([inputs, v], i) => {
        const x = 14 + (i % 4) * 82;
        const y = 30 + Math.floor(i / 4) * 56;
        const tone = VALENCE_TONE[v] ?? "idle";
        return (
          <g key={inputs}>
            <rect
              x={x}
              y={y}
              width={74}
              height={46}
              rx={4}
              fill={v === 3 ? toneColor("block") : PAPER}
              fillOpacity={v === 3 ? 0.15 : 1}
              stroke={v === 3 ? toneColor("block") : GRID}
            />
            <Label x={x + 37} y={y + 18} size={11} mono weight={700} tone="on">
              {inputs.split("").join(" ")}
            </Label>
            <Label x={x + 37} y={y + 35} size={9} weight={700} tone={tone}>
              {label(v)}
            </Label>
          </g>
        );
      })}
    </Diagram>
  );
}

/* ---------- Chapter 4: every schedule, explored ---------- */

function ExploreScene({ copy, share, ended }: SceneProps) {
  const rows = RECORDED.explore;
  const max = Math.max(...rows.map((r) => r.states));
  const grow = ended ? 1 : Math.min(1, share * 1.2);
  return (
    <Diagram width={WIDTH} height={176} title={copy.title}>
      <Label x={10} y={14} anchor="start" size={9} tone="idle">
        {copy.exploreTitle}
      </Label>
      {rows.map((row, i) => {
        const y = 36 + i * 30;
        return (
          <g key={row.rounds}>
            <Label x={10} y={y + 4} anchor="start" size={9} weight={700} tone="on">
              {copy.rounds(row.rounds)}
            </Label>
            <rect
              x={70}
              y={y - 6}
              width={(row.states / max) * 130 * grow}
              height={12}
              rx={2}
              fill={toneColor("on")}
              fillOpacity={0.5}
            />
            <Label x={208} y={y - 4} anchor="start" size={8} mono tone="idle">
              {copy.states(row.states.toLocaleString("en-US"))}
            </Label>
            <Label x={208} y={y + 10} anchor="start" size={8} mono tone="block">
              {copy.longest(row.longestUndecided)}
            </Label>
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH / 2} y={164} size={10} weight={700} tone="on">
          {copy.agreement}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: coins against a scheduler that can't see them ---------- */

function CoinScene({ copy, share, ended }: SceneProps) {
  const { hist, mean, max } = RECORDED.coin;
  const top = Math.max(...hist.map(([, n]) => n));
  const grow = ended ? 1 : Math.min(1, share * 1.2);
  const x0 = 24;
  const step = 15;
  const base = 130;
  return (
    <Diagram width={WIDTH} height={176} title={copy.title}>
      <Label x={10} y={14} anchor="start" size={9} tone="idle">
        {copy.coinTitle}
      </Label>
      <line x1={x0} y1={base} x2={x0 + 20 * step} y2={base} stroke={GRID} />
      {hist.map(([round, n]) => {
        const h = (n / top) * 90 * grow;
        const x = x0 + (round - 2) * step;
        return (
          <rect
            key={round}
            x={x}
            y={base - h}
            width={step - 3}
            height={h}
            fill={toneColor("on")}
            fillOpacity={0.55}
          />
        );
      })}
      {[2, 5, 10, 15, 21].map((round) => (
        <Label key={round} x={x0 + (round - 2) * step + 6} y={base + 12} size={8} mono tone="idle">
          {String(round)}
        </Label>
      ))}
      {ended ? (
        <>
          <Label x={WIDTH - 10} y={40} anchor="end" size={9.5} mono weight={700} tone="on">
            {`${copy.mean(mean)}, ${copy.max(max)}`}
          </Label>
          <Label x={10} y={164} anchor="start" size={9} tone="fail">
            {copy.keepNever(RECORDED.keepSplit.rounds)}
          </Label>
        </>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 6: after global stabilization ---------- */

function GstScene({ copy, share, ended }: SceneProps) {
  const g = RECORDED.afterGst;
  const rows: { readonly label: string; readonly text: string; readonly tone: Tone }[] = [
    {
      label: copy.gstRows.noCrash,
      text: copy.decidesWithin(g.coordinator.longestUndecided + 1),
      tone: "on",
    },
    {
      label: copy.gstRows.crashCoordinator,
      text: copy.decidesWithin(g.coordinatorCrash.longestUndecided + 1),
      tone: "on",
    },
    {
      label: copy.gstRows.crashKeep,
      text: copy.neverRuns(g.keepCrash.undecidedEnds),
      tone: "fail",
    },
  ];
  const shown = ended ? rows.length : Math.floor(share * 1.2 * rows.length);
  return (
    <Diagram width={WIDTH} height={130} title={copy.title}>
      <Label x={10} y={14} anchor="start" size={9} tone="idle">
        {copy.gstTitle}
      </Label>
      {rows.slice(0, shown).map((row, i) => {
        const y = 44 + i * 30;
        return (
          <g key={row.label}>
            <Label x={10} y={y} anchor="start" size={9.5} weight={700} tone="on">
              {row.label}
            </Label>
            <Label x={WIDTH - 10} y={y} anchor="end" size={9.5} mono weight={700} tone={row.tone}>
              {row.text}
            </Label>
            <line x1={10} y1={y + 10} x2={WIDTH - 10} y2={y + 10} stroke={GRID} />
          </g>
        );
      })}
    </Diagram>
  );
}
