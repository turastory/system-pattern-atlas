import { COPY } from "@/entities/pattern/catalog/gossip-protocol/copy";
import { RECORDED } from "@/entities/pattern/catalog/gossip-protocol/recordedRuns";
import {
  allToAll,
  detectRuns,
  lossyRuns,
  outcomeOf,
  SIZES,
  SPREAD_SCENE,
  spreadRuns,
  spreadSummary,
  type SceneId,
} from "@/entities/pattern/catalog/gossip-protocol/simulation";
import { heardBy, ringPoint, seconds } from "@/entities/pattern/catalog/gossip-protocol/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { FAINT, GRID, PAPER, STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_800;

const SPREAD = spreadRuns(RECORDED).find(
  (run) => run.n === SPREAD_SCENE.n && run.run === SPREAD_SCENE.run,
);
const SUMMARY = spreadSummary(RECORDED);
const DETECT = detectRuns(RECORDED);
const LOSSY = lossyRuns(RECORDED);

/** Cluster sizes the all-to-all scene steps through, each for STEP_MS. */
const RING_SIZES = [8, 16, 32] as const;
const STEP_MS = 2_000;
/** Recorded windows (ms) and how many times slower each timeline scene plays them. */
const SPREAD_WINDOW = { from: -100, to: 500, slow: 8 } as const;
const DETECT_WINDOW = { from: 0, to: 11_000, slow: 0.5 } as const;
const BAR_MS = 4_000;

type Copy = (typeof COPY)[keyof typeof COPY];

const sceneLength = (scene: SceneId): number => {
  if (scene === "all-to-all") return RING_SIZES.length * STEP_MS;
  if (scene === "probe") return BAR_MS;
  const window = scene === "spread" ? SPREAD_WINDOW : DETECT_WINDOW;
  return (window.to - window.from) * window.slow;
};

/** One chapter's scene: arithmetic for all-to-all, recorded memberlist runs for the rest. */
export function GossipScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const length = sceneLength(scene);
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const ms = Math.min(time, length);
  const outcome = outcomeOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene === "all-to-all" ? (
        <AllToAllView
          step={Math.min(RING_SIZES.length - 1, Math.floor(ms / STEP_MS))}
          copy={copy}
        />
      ) : scene === "spread" ? (
        <SpreadView at={SPREAD_WINDOW.from + ms / SPREAD_WINDOW.slow} copy={copy} />
      ) : scene === "probe" ? (
        <ProbeView grow={ms / BAR_MS} copy={copy} />
      ) : (
        <SuspicionView at={DETECT_WINDOW.from + ms / DETECT_WINDOW.slow} copy={copy} />
      )}
      {ended && outcome ? (
        <Label x={342} y={232} anchor="end" size={12} weight={700} tone="on">
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- A ring of nodes ---------- */

const CENTER: Point = [104, 124];
const RADIUS = 78;

function Ring({
  n,
  heard,
  source,
}: {
  readonly n: number;
  readonly heard: ReadonlySet<number>;
  readonly source?: number;
}) {
  return (
    <g>
      {Array.from({ length: n }, (_, index) => {
        const [x, y] = ringPoint(CENTER, RADIUS, index, n);
        const on = heard.has(index);
        return (
          <circle
            key={index}
            cx={x}
            cy={y}
            r={n > 16 ? 4.5 : 6}
            fill={index === source ? STATE.probe.strong : on ? toneColor("on") : PAPER}
            stroke={index === source ? STATE.probe.strong : on ? toneColor("on") : WIRE}
            strokeWidth={1.2}
          />
        );
      })}
    </g>
  );
}

/* ---------- All-to-all heartbeats ---------- */

function AllToAllView({ step, copy }: { readonly step: number; readonly copy: Copy }) {
  const n = RING_SIZES[step] ?? 8;
  const points = Array.from({ length: n }, (_, index) => ringPoint(CENTER, RADIUS, index, n));
  const lines: [Point, Point][] = [];
  points.forEach((a, i) => points.slice(i + 1).forEach((b) => lines.push([a, b])));
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on">
        {copy.nodes(n)}
      </Label>
      {lines.map(([a, b], index) => (
        <line
          key={index}
          x1={a[0]}
          y1={a[1]}
          x2={b[0]}
          y2={b[1]}
          stroke={FAINT}
          strokeWidth={n > 16 ? 0.25 : 0.6}
        />
      ))}
      <Ring n={n} heard={new Set(points.map((_, index) => index))} />
      <Label x={342} y={16} anchor="end" size={10} weight={600} tone="on">
        {copy.allHeader}
      </Label>
      <Label x={252} y={48} anchor="end" size={9}>
        {copy.tableN}
      </Label>
      <Label x={342} y={48} anchor="end" size={9}>
        {copy.tableMessages}
      </Label>
      {SIZES.map((size, index) => {
        const shown = size <= n || step === RING_SIZES.length - 1;
        const current = size === n;
        return shown ? (
          <g key={size}>
            <Label
              x={252}
              y={70 + index * 22}
              anchor="end"
              size={10}
              mono
              tone={current ? "on" : "idle"}
            >
              {String(size)}
            </Label>
            <Label
              x={342}
              y={70 + index * 22}
              anchor="end"
              size={10}
              mono
              weight={current ? 700 : 400}
              tone={current ? "on" : "idle"}
            >
              {String(allToAll(size).messages)}
            </Label>
          </g>
        ) : null;
      })}
      <Label x={10} y={232} anchor="start" size={11} weight={600} tone="on" mono>
        {copy.allCaption}
      </Label>
    </g>
  );
}

/* ---------- One message spreading ---------- */

function SpreadView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const receipts = SPREAD?.receipts ?? [];
  const heard = heardBy(receipts, at);
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.spreadHeader(heard.size, SPREAD_SCENE.n)}
      </Label>
      <Ring n={SPREAD_SCENE.n} heard={heard} source={0} />
      <Label x={104} y={124} size={10} mono tone="idle">
        {at >= 0 ? `${Math.round(at)}ms` : "0ms"}
      </Label>
      <Label x={232} y={48} anchor="end" size={9}>
        {copy.tableN}
      </Label>
      <Label x={290} y={48} anchor="end" size={9}>
        {copy.tableLast}
      </Label>
      <Label x={342} y={48} anchor="end" size={9}>
        {copy.tableHop}
      </Label>
      {SUMMARY.map((row, index) => (
        <g key={row.n}>
          <Label x={232} y={70 + index * 22} anchor="end" size={10} mono tone="on">
            {String(row.n)}
          </Label>
          <Label x={290} y={70 + index * 22} anchor="end" size={10} mono tone="on">
            {seconds(row.medianLastMs)}
          </Label>
          <Label x={342} y={70 + index * 22} anchor="end" size={10} mono tone="on">
            {String(row.maxHop)}
          </Label>
        </g>
      ))}
      <Label x={10} y={232} anchor="start" size={11} weight={600} tone="on">
        {copy.spreadCaption}
      </Label>
    </g>
  );
}

/* ---------- Suspicions under loss, with and without indirect probes ---------- */

const BAR_X = 128;
const BAR_W = 170;

function ProbeView({ grow, copy }: { readonly grow: number; readonly copy: Copy }) {
  const max = Math.max(...LOSSY.map((run) => run.suspicions));
  const share = Math.min(1, Math.max(0, grow));
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on">
        {copy.probeHeader}
      </Label>
      {LOSSY.map((run, index) => {
        const y = 52 + index * 42 + (index >= 2 ? 10 : 0);
        const tone = run.indirect === 0 ? "fail" : "on";
        return (
          <g key={`${run.loss}-${run.indirect}`}>
            <Label x={BAR_X - 8} y={y} anchor="end" size={10} weight={600} tone="on">
              {copy.probeRow(run.loss, run.indirect)}
            </Label>
            <rect x={BAR_X} y={y - 7} width={BAR_W} height={14} fill={GRID} />
            <rect
              x={BAR_X}
              y={y - 7}
              width={(run.suspicions / max) * BAR_W * share}
              height={14}
              fill={toneColor(tone)}
            />
            <Label x={342} y={y} anchor="end" size={10} mono tone={tone}>
              {String(Math.round(run.suspicions * share))}
            </Label>
            {run.declaredDead.length > 0 && share >= 1 ? (
              <Label x={BAR_X} y={y + 17} anchor="start" size={9} mono tone="fail">
                {copy.declared(run.declaredDead.length)}
              </Label>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

/* ---------- Suspicion, then dead, per cluster size ---------- */

const AXIS_X = 52;
const AXIS_W = 250;
const axisX = (ms: number) =>
  AXIS_X + (Math.min(ms, DETECT_WINDOW.to) / (DETECT_WINDOW.to - DETECT_WINDOW.from)) * AXIS_W;

function SuspicionView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on">
        {copy.suspicionHeader}
      </Label>
      <rect
        x={196}
        y={11}
        width={10}
        height={8}
        fill={STATE.block.soft}
        stroke={STATE.block.strong}
      />
      <Label x={210} y={16} anchor="start" size={9}>
        {copy.legendSuspect}
      </Label>
      <rect x={254} y={10} width={3} height={10} fill={STATE.fail.strong} />
      <Label x={261} y={16} anchor="start" size={9}>
        {copy.legendDead}
      </Label>
      {DETECT.map((run, index) => {
        const y = 46 + index * 32;
        const suspected = at >= run.firstSuspectMs;
        const declared = at >= run.declaredMs;
        return (
          <g key={run.n}>
            <Label x={AXIS_X - 8} y={y} anchor="end" size={10} mono tone="on">
              {`n=${run.n}`}
            </Label>
            <line x1={AXIS_X} x2={AXIS_X + AXIS_W} y1={y} y2={y} stroke={GRID} />
            {suspected ? (
              <rect
                x={axisX(run.firstSuspectMs)}
                y={y - 6}
                width={axisX(Math.min(at, run.declaredMs)) - axisX(run.firstSuspectMs)}
                height={12}
                fill={STATE.block.soft}
                stroke={STATE.block.strong}
                strokeWidth={0.8}
              />
            ) : null}
            {declared ? (
              <>
                <rect
                  x={axisX(run.declaredMs) - 1.5}
                  y={y - 8}
                  width={3}
                  height={16}
                  fill={STATE.fail.strong}
                />
                <Label x={342} y={y} anchor="end" size={10} mono tone="fail">
                  {seconds(run.declaredMs)}
                </Label>
              </>
            ) : null}
          </g>
        );
      })}
      <line x1={axisX(at)} x2={axisX(at)} y1={36} y2={186} stroke={FAINT} strokeWidth={0.8} />
      {[0, 5_000, 10_000].map((tick) => (
        <Label key={tick} x={axisX(tick)} y={200} size={8} mono>
          {`${tick / 1000}s`}
        </Label>
      ))}
      <Label x={10} y={232} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.suspicionCaption}
      </Label>
    </g>
  );
}
