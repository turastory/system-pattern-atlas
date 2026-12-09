import { COPY } from "@/entities/pattern/catalog/improper-instantiation/copy";
import {
  type BenchName,
  RECORDED,
} from "@/entities/pattern/catalog/improper-instantiation/recordedRuns";
import {
  acceptedRange,
  counters,
  GRID,
  GRID_SCENES,
  gridCells,
  SCENE_TIMING,
  type SceneId,
} from "@/entities/pattern/catalog/improper-instantiation/simulation";
import {
  CELL_FILL,
  cellXY,
  grouped,
  nsLabel,
} from "@/entities/pattern/catalog/improper-instantiation/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID as GRID_LINE, PAPER, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const COLUMNS = 25;
const CELL = 11;
const GAP = 2.4;

type Copy = (typeof COPY)["ko" | "en"];

/** Chapters 1, 2 and 4: 1,000 requests as 100 cells, with the run's counters. */
function GridScene({ copy, scene, share }: { copy: Copy; scene: SceneId; share: number }) {
  const run = GRID_SCENES[scene]!;
  const cells = gridCells(run, share);
  const c = counters(run, share);
  const top = 26;
  const rows = GRID.cells / COLUMNS;
  const bottom = top + rows * (CELL + GAP);
  return (
    <Diagram width={WIDTH} height={bottom + 50} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {cells.map((state, i) => {
        const { x, y } = cellXY(i, COLUMNS, CELL, GAP);
        return (
          <rect
            key={i}
            x={X0 + x}
            y={top + y}
            width={CELL}
            height={CELL}
            rx={2}
            fill={state === "pending" ? PAPER : CELL_FILL[state]}
            stroke={state === "pending" ? GRID_LINE : "none"}
            strokeWidth={0.8}
          />
        );
      })}
      <Label x={X0} y={bottom + 10} anchor="start" size={9.5} mono weight={700} tone="block">
        {copy.newConns(grouped(c.accepted))}
      </Label>
      <Label x={180} y={bottom + 10} anchor="start" size={9.5} mono weight={700} tone="on">
        {copy.open(grouped(c.open))}
      </Label>
      <Label x={X0} y={bottom + 25} anchor="start" size={9.5} mono weight={700} tone="on">
        {copy.goroutines(grouped(c.goroutines))}
      </Label>
      <Label x={180} y={bottom + 25} anchor="start" size={9.5} mono weight={700} tone="on">
        {copy.timeWait(grouped(c.timeWait))}
      </Label>
      <Label x={X0} y={bottom + 41} anchor="start" size={8.5}>
        {copy.legend}
      </Label>
    </Diagram>
  );
}

const BENCH_ORDER: readonly BenchName[] = [
  "httpPerRequest",
  "httpShared",
  "tlsPerRequest",
  "tlsShared",
];
const BAR_X = 112;
const BAR_W = 168;

/** Chapter 3: ns per request from go test -bench, as bars against the slowest. */
function BenchScene({ copy, share }: { copy: Copy; share: number }) {
  const max = Math.max(...BENCH_ORDER.map((name) => RECORDED.bench[name].ns));
  return (
    <Diagram width={WIDTH} height={30 + BENCH_ORDER.length * 24 + 6} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.tls}
      </Label>
      {BENCH_ORDER.map((name, i) => {
        const y = 30 + i * 24;
        const t = Math.max(0, Math.min(1, share * 1.3 - i * 0.1));
        const { ns } = RECORDED.bench[name];
        const isPerRequest = name.endsWith("PerRequest");
        return (
          <g key={name}>
            <Label x={X0} y={y + 6} anchor="start" size={9} mono tone="on">
              {copy.bench[name]}
            </Label>
            <rect
              x={BAR_X}
              y={y}
              width={Math.max(1.5, (ns / max) * BAR_W * t)}
              height={12}
              fill={isPerRequest ? STATE.block.strong : STATE.probe.strong}
            />
            {t >= 1 ? (
              <Label x={X1} y={y + 6} anchor="end" size={9} mono weight={700} tone="on">
                {nsLabel(ns)}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

const MAX_CONNS = 300;

/** Chapter 5: new connections in five runs with the default and a larger idle pool. */
function ConcurrentScene({ copy, share }: { copy: Copy; share: number }) {
  const settings = ["default", "tuned"] as const;
  return (
    <Diagram width={WIDTH} height={30 + settings.length * 68} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.concurrent}
      </Label>
      {settings.map((setting, g) => {
        const top = 32 + g * 68;
        const runs = RECORDED.concurrent[setting].accepted;
        const [lo, hi] = acceptedRange(setting);
        const isDone = share >= 1;
        return (
          <g key={setting}>
            <Label x={X0} y={top} anchor="start" size={9.5} mono weight={700} tone="on">
              {copy.idle[setting]}
            </Label>
            {runs.map((accepted, i) => {
              const y = top + 9 + i * 8.5;
              const t = Math.max(0, Math.min(1, share * 1.25 - i * 0.05));
              return (
                <rect
                  key={i}
                  x={X0}
                  y={y}
                  width={Math.max(1.5, (accepted / MAX_CONNS) * 230 * t)}
                  height={6}
                  fill={setting === "default" ? STATE.block.strong : STATE.probe.strong}
                />
              );
            })}
            {isDone ? (
              <Label x={X1} y={top + 30} anchor="end" size={9} mono weight={700} tone="on">
                {copy.range(grouped(lo), grouped(hi))}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/** One chapter's scene, looping. */
export function ConnectionScene({ scene }: { scene: SceneId }) {
  const copy = COPY[useLocale()];
  const period = SCENE_TIMING.playMs + SCENE_TIMING.holdMs;
  const elapsed = useLoopTime(period, SCENE_TIMING.playMs + 50);
  const share = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "tls") return <BenchScene copy={copy} share={share} />;
  if (scene === "concurrent") return <ConcurrentScene copy={copy} share={share} />;
  return <GridScene copy={copy} scene={scene} share={share} />;
}
