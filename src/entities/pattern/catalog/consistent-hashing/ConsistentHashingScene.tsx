import { COPY } from "@/entities/pattern/catalog/consistent-hashing/copy";
import {
  BOUNDED,
  MOVED,
  REMOVAL,
  RING_V1_FROM,
  SCENE_TIMING,
  SPREAD,
  type SceneId,
} from "@/entities/pattern/catalog/consistent-hashing/simulation";
import {
  count,
  moduloSample,
  MOVED_COLOR,
  NEW_COLOR,
  NEW_NODE,
  onRing,
  percent,
  ringSample,
} from "@/entities/pattern/catalog/consistent-hashing/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, INK, PAPER, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;

type Copy = (typeof COPY)["ko" | "en"];

/** Which of `n` items, shown one after another over the scene, are visible at `progress`. */
const shownCount = (n: number, progress: number) => Math.min(n, Math.floor(progress * n * 1.05));

const BAR_X = 128;
const BAR_W = 150;

/** Horizontal bars of moved fractions with a dashed line at the ideal 1/5. */
function MovedBars({
  labels,
  values,
  progress,
  y0,
  copy,
}: {
  labels: readonly string[];
  values: readonly number[];
  progress: number;
  y0: number;
  copy: Copy;
}) {
  const shown = shownCount(values.length, progress);
  const idealX = BAR_X + 0.2 * BAR_W;
  return (
    <g>
      <Label x={idealX} y={y0 - 12} size={8.5} mono>
        {copy.ideal}
      </Label>
      {values.map((value, index) => {
        const y = y0 + index * 24;
        const isShown = index < shown;
        const isBad = value > 0.3;
        return (
          <g key={labels[index]} opacity={isShown ? 1 : 0.25}>
            <Label x={X0} y={y + 5} anchor="start" size={9.5} mono tone="on">
              {labels[index]}
            </Label>
            <rect x={BAR_X} y={y} width={BAR_W} height={10} fill="none" stroke={WIRE} />
            <rect
              x={BAR_X}
              y={y}
              width={isShown ? value * BAR_W : 0}
              height={10}
              fill={isBad ? MOVED_COLOR : NEW_COLOR}
            />
            {isShown ? (
              <Label
                x={X1}
                y={y + 5}
                anchor="end"
                size={10}
                mono
                weight={700}
                tone={isBad ? "block" : "probe"}
              >
                {percent(value)}
              </Label>
            ) : null}
          </g>
        );
      })}
      <line
        x1={idealX}
        x2={idealX}
        y1={y0 - 6}
        y2={y0 + values.length * 24 - 8}
        stroke={INK}
        strokeWidth={0.8}
        strokeDasharray="2 2"
      />
    </g>
  );
}

const CELL = 6.8;

/** Chapter 1: hash mod N moves most keys when a fifth node joins. */
function ModuloScene({ copy, progress }: { copy: Copy; progress: number }) {
  const moved = moduloSample();
  const shown = shownCount(moved.length, progress);
  return (
    <Diagram width={WIDTH} height={140} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.modulo}
      </Label>
      <MovedBars
        labels={copy.modulo}
        values={[MOVED.modulo, MOVED.nginxHash]}
        progress={progress}
        y0={38}
        copy={copy}
      />
      <Label x={X0} y={94} anchor="start" size={9} mono>
        {copy.sampleKeys}
      </Label>
      {moved.map((isMoved, index) => (
        <rect
          key={index}
          x={X0 + index * CELL}
          y={102}
          width={CELL - 1.4}
          height={10}
          fill={index < shown ? (isMoved ? MOVED_COLOR : INK) : FAINT}
        />
      ))}
      {progress >= 1 ? (
        <Label x={X0} y={128} anchor="start" size={10} mono weight={700} tone="block">
          {copy.movedKeys(moved.filter(Boolean).length)}
        </Label>
      ) : null}
    </Diagram>
  );
}

const CX = 118;
const CY = 106;
const R = 68;

/** Chapter 2: a ring with one point per node; node-4 takes only the arc just before it. */
function RingScene({ copy, progress }: { copy: Copy; progress: number }) {
  const sample = ringSample(1);
  const isJoined = progress >= 0.3;
  const isMoving = progress >= 0.5;
  const movedCount = sample.keys.filter((key) => key.before !== key.after).length;
  return (
    <Diagram width={WIDTH} height={200} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.ring}
      </Label>
      <circle cx={CX} cy={CY} r={R} fill="none" stroke={WIRE} strokeWidth={1.2} />
      {sample.keys.map((key, index) => {
        const [x, y] = onRing(CX, CY, R, key.at);
        const isMoved = isMoving && key.before !== key.after;
        return <circle key={index} cx={x} cy={y} r={2.3} fill={isMoved ? MOVED_COLOR : INK} />;
      })}
      {sample.points.map((point) => {
        const isNew = point.node === NEW_NODE;
        if (isNew && !isJoined) return null;
        const [x, y] = onRing(CX, CY, R, point.at);
        const [lx, ly] = onRing(CX, CY, R + 14, point.at);
        return (
          <g key={point.node}>
            <circle
              cx={x}
              cy={y}
              r={5}
              fill={isNew ? NEW_COLOR : PAPER}
              stroke={isNew ? NEW_COLOR : INK}
              strokeWidth={1.4}
            />
            <Label
              x={lx}
              y={ly}
              anchor={lx >= CX ? "start" : "end"}
              size={8.5}
              mono
              weight={isNew ? 700 : 400}
              tone={isNew ? "probe" : "on"}
            >
              {point.node}
            </Label>
          </g>
        );
      })}
      {isMoving ? (
        <g>
          <Label x={236} y={88} anchor="start" size={10.5} mono weight={700} tone="block">
            {copy.movedShare(percent(MOVED.ringV1))}
          </Label>
          <Label x={236} y={106} anchor="start" size={9.5} mono>
            {copy.fromOne(`node-${RING_V1_FROM.findIndex((n) => n > 0)}`)}
          </Label>
          <Label x={236} y={124} anchor="start" size={9.5} mono>
            {`${copy.sampleKeys}: ${movedCount}`}
          </Label>
        </g>
      ) : null}
    </Diagram>
  );
}

const AXIS_X = 64;
const UNIT = 60;

/** Chapter 3: more points per node even out the keys per node; a leaving node spreads its keys. */
function VnodesScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows = SPREAD.filter((run) => run.label !== "jump");
  const shown = shownCount(rows.length + REMOVAL.length, progress);
  const meanX = AXIS_X + UNIT;
  return (
    <Diagram width={WIDTH} height={196} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.vnodes}
      </Label>
      <line
        x1={meanX}
        x2={meanX}
        y1={24}
        y2={30 + rows.length * 22}
        stroke={INK}
        strokeWidth={0.8}
        strokeDasharray="2 2"
      />
      {rows.map((run, index) => {
        const y = 32 + index * 22;
        const isShown = index < shown;
        const isBad = run.maxOverMean > 1.3;
        return (
          <g key={run.label} opacity={isShown ? 1 : 0.25}>
            <Label x={X0} y={y + 4} anchor="start" size={9.5} mono tone="on">
              {copy.points(run.points / 10)}
            </Label>
            <line
              x1={AXIS_X}
              x2={AXIS_X + 3 * UNIT}
              y1={y + 4}
              y2={y + 4}
              stroke={WIRE}
              strokeWidth={0.8}
            />
            {isShown ? (
              <rect
                x={AXIS_X + run.minOverMean * UNIT}
                y={y}
                width={(run.maxOverMean - run.minOverMean) * UNIT}
                height={8}
                fill={isBad ? MOVED_COLOR : NEW_COLOR}
              />
            ) : null}
            {isShown ? (
              <Label
                x={X1}
                y={y + 4}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={isBad ? "block" : "probe"}
              >
                {copy.maxMin(run.maxOverMean.toFixed(2), run.minOverMean.toFixed(2))}
              </Label>
            ) : null}
          </g>
        );
      })}
      <Label x={X0} y={130} anchor="start" size={10.5} mono>
        {copy.header.removal}
      </Label>
      {REMOVAL.map((run, index) => {
        const y = 146 + index * 22;
        const isShown = rows.length + index < shown;
        let x = AXIS_X;
        const receivers = run.movedTo.filter((n) => n > 0).length;
        return (
          <g key={run.vnodes} opacity={isShown ? 1 : 0.25}>
            <Label x={X0} y={y + 4} anchor="start" size={9.5} mono tone="on">
              {copy.removal(run.vnodes)}
            </Label>
            {run.movedTo.map((n, segment) => {
              const width = (n / run.removed) * 3 * UNIT;
              const rect = (
                <rect
                  key={segment}
                  x={x}
                  y={y}
                  width={width}
                  height={8}
                  fill={isShown ? INK : FAINT}
                  stroke={PAPER}
                  strokeWidth={1.6}
                />
              );
              x += width;
              return rect;
            })}
            {isShown ? (
              <Label
                x={X1}
                y={y + 4}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={receivers === 1 ? "block" : "probe"}
              >
                {copy.receivers(receivers)}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/** Chapter 4: keys moved by each method when a fifth node joins. */
function JumpScene({ copy, progress }: { copy: Copy; progress: number }) {
  return (
    <Diagram width={WIDTH} height={160} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.jump}
      </Label>
      <MovedBars
        labels={copy.jump}
        values={[MOVED.modulo, MOVED.nginxHash, MOVED.ringV100, MOVED.nginxConsistent, MOVED.jump]}
        progress={progress}
        y0={38}
        copy={copy}
      />
    </Diagram>
  );
}

const BASE = 162;
const PLOT_H = 112;
const SLOT = 31;
const PLOT_X = 34;

/** Chapter 5: requests per node, plain ring against bounded loads with factor 1.25. */
function BoundedScene({ copy, progress }: { copy: Copy; progress: number }) {
  const max = Math.max(...BOUNDED.plain);
  const height = (n: number) => (n / max) * PLOT_H * Math.min(1, progress * 1.4);
  const capY = BASE - (BOUNDED.capacity / max) * PLOT_H;
  return (
    <Diagram width={WIDTH} height={210} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.bounded}
      </Label>
      <rect x={X0} y={22} width={8} height={8} fill={INK} />
      <Label x={X0 + 12} y={26} anchor="start" size={9} mono tone="on">
        {copy.plain}
      </Label>
      <rect x={120} y={22} width={8} height={8} fill={NEW_COLOR} />
      <Label x={132} y={26} anchor="start" size={9} mono tone="probe">
        {copy.bounded}
      </Label>
      <line x1={PLOT_X - 4} x2={X1} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={0.8} />
      <line
        x1={PLOT_X - 4}
        x2={X1}
        y1={capY}
        y2={capY}
        stroke={NEW_COLOR}
        strokeWidth={0.8}
        strokeDasharray="3 2"
      />
      <Label x={X1} y={capY - 6} anchor="end" size={8.5} mono tone="probe">
        {copy.cap(count(BOUNDED.capacity))}
      </Label>
      {BOUNDED.plain.map((plain, index) => {
        const x = PLOT_X + index * SLOT;
        const bounded = BOUNDED.bounded[index]!;
        const isOver = plain > BOUNDED.capacity;
        return (
          <g key={index}>
            <rect
              x={x}
              y={BASE - height(plain)}
              width={11}
              height={height(plain)}
              fill={isOver ? MOVED_COLOR : INK}
            />
            <rect
              x={x + 12}
              y={BASE - height(bounded)}
              width={11}
              height={height(bounded)}
              fill={NEW_COLOR}
            />
            <Label x={x + 11.5} y={BASE + 10} size={8} mono>
              {index}
            </Label>
          </g>
        );
      })}
      {progress >= 1 ? (
        <g>
          <Label x={X0} y={190} anchor="start" size={9.5} mono weight={700} tone="block">
            {`${copy.plain}: ${copy.maxOverMean(BOUNDED.plainMaxOverMean.toFixed(2))}`}
          </Label>
          <Label x={X0} y={204} anchor="start" size={9.5} mono weight={700} tone="probe">
            {`${copy.bounded}: ${copy.displaced(count(BOUNDED.displaced))}`}
          </Label>
        </g>
      ) : null}
    </Diagram>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function ConsistentHashingScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "modulo") return <ModuloScene copy={copy} progress={progress} />;
  if (scene === "ring") return <RingScene copy={copy} progress={progress} />;
  if (scene === "vnodes") return <VnodesScene copy={copy} progress={progress} />;
  if (scene === "jump") return <JumpScene copy={copy} progress={progress} />;
  return <BoundedScene copy={copy} progress={progress} />;
}
