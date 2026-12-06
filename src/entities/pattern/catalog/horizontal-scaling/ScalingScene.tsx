import { COPY } from "@/entities/pattern/catalog/horizontal-scaling/copy";
import {
  FIT_SCALE,
  FIT_SHARED,
  SCALE,
  SCENE_TIMING,
  SESSIONS,
  SHARED,
  type SceneId,
  type ThroughputRun,
  VERTICAL,
} from "@/entities/pattern/catalog/horizontal-scaling/simulation";
import {
  CAP_COLOR,
  count,
  GROW_COLOR,
  LOST_COLOR,
  oneDecimal,
} from "@/entities/pattern/catalog/horizontal-scaling/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, INK, PAPER, ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import { relativeCapacity } from "@/snippets/horizontal-scaling/usl";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;

type Copy = (typeof COPY)["ko" | "en"];

const clamp = (value: number) => Math.max(0, Math.min(1, value));

const BAR_X = 184;
const BAR_W = 150;
const RPS_MAX = 600;
const NODE_X = 92;

/** Instance boxes: one box with `chips` vCPUs for vertical, else `boxes` one-vCPU boxes. */
function Nodes({
  y,
  boxes,
  chips,
  lit,
}: {
  y: number;
  boxes: number;
  chips: number;
  lit: boolean;
}) {
  if (chips > 0)
    return (
      <g>
        <rect
          x={NODE_X}
          y={y - 2}
          width={14 + chips * 14}
          height={18}
          rx={3}
          fill={ROLE_FILL.service}
          stroke={INK}
          strokeWidth={0.8}
        />
        {Array.from({ length: chips }, (_, i) => (
          <rect
            key={i}
            x={NODE_X + 7 + i * 14}
            y={y + 2}
            width={10}
            height={10}
            fill={lit ? GROW_COLOR : FAINT}
          />
        ))}
      </g>
    );
  return (
    <g>
      {Array.from({ length: boxes }, (_, i) => (
        <g key={i}>
          <rect
            x={NODE_X + i * 26}
            y={y - 2}
            width={22}
            height={18}
            rx={3}
            fill={ROLE_FILL.service}
            stroke={INK}
            strokeWidth={0.8}
          />
          <rect
            x={NODE_X + 6 + i * 26}
            y={y + 2}
            width={10}
            height={10}
            fill={lit ? GROW_COLOR : FAINT}
          />
        </g>
      ))}
    </g>
  );
}

/** Three runs, one row each: the label, the instances, a throughput bar and its numbers. */
function ThroughputRows({
  copy,
  runs,
  kind,
  progress,
  cap,
}: {
  copy: Copy;
  runs: readonly ThroughputRun[];
  kind: "vertical" | "scale";
  progress: number;
  cap?: number;
}) {
  return (
    <g>
      {runs.map((run, index) => {
        const y = 30 + index * 44;
        const t = clamp((progress - index * 0.28) / 0.25);
        const width = (run.rps / RPS_MAX) * BAR_W * t;
        const isCapped = cap !== undefined && index > 0;
        return (
          <g key={run.size} opacity={t > 0 ? 1 : 0.3}>
            <Label x={X0} y={y + 10} anchor="start" size={9.5} mono tone="on">
              {kind === "vertical" ? copy.vcpu(run.size) : copy.instances(run.size)}
            </Label>
            <Nodes
              y={y}
              boxes={kind === "scale" ? run.size : 0}
              chips={kind === "vertical" ? run.size : 0}
              lit={t > 0}
            />
            <rect x={BAR_X} y={y} width={BAR_W} height={14} fill="none" stroke={GRID} />
            <rect
              x={BAR_X}
              y={y}
              width={width}
              height={14}
              fill={isCapped ? CAP_COLOR : GROW_COLOR}
            />
            {t >= 1 ? (
              <Label
                x={BAR_X}
                y={y + 26}
                anchor="start"
                size={9}
                mono
                weight={700}
                tone={isCapped ? "block" : "probe"}
              >
                {copy.rpsP50(oneDecimal(run.rps), oneDecimal(run.p50Ms))}
              </Label>
            ) : null}
          </g>
        );
      })}
      {cap !== undefined ? (
        <g>
          {runs.map((run, index) => (
            <line
              key={run.size}
              x1={BAR_X + (cap / RPS_MAX) * BAR_W}
              x2={BAR_X + (cap / RPS_MAX) * BAR_W}
              y1={26 + index * 44}
              y2={48 + index * 44}
              stroke={CAP_COLOR}
              strokeWidth={1}
              strokeDasharray="3 2"
            />
          ))}
          <Label
            x={BAR_X + (cap / RPS_MAX) * BAR_W + 4}
            y={160}
            anchor="start"
            size={8.5}
            mono
            weight={700}
            tone="block"
          >
            {copy.pg}
          </Label>
        </g>
      ) : null}
    </g>
  );
}

/** Chapter 1: one instance on a bigger machine. */
function VerticalScene({ copy, progress }: { copy: Copy; progress: number }) {
  return (
    <Diagram width={WIDTH} height={164} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.vertical}
      </Label>
      <ThroughputRows copy={copy} runs={VERTICAL} kind="vertical" progress={progress} />
    </Diagram>
  );
}

/** Chapter 2: more instances of the same size behind nginx. */
function ScaleScene({ copy, progress }: { copy: Copy; progress: number }) {
  return (
    <Diagram width={WIDTH} height={164} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.scale}
      </Label>
      <ThroughputRows copy={copy} runs={SCALE} kind="scale" progress={progress} />
    </Diagram>
  );
}

/** Chapter 3: every request also queries one PostgreSQL; throughput stops near its limit. */
function SharedScene({ copy, progress }: { copy: Copy; progress: number }) {
  const cap = Math.max(...SHARED.map((run) => run.rps));
  return (
    <Diagram width={WIDTH} height={164} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.shared}
      </Label>
      <ThroughputRows copy={copy} runs={SHARED} kind="scale" progress={progress} cap={cap} />
    </Diagram>
  );
}

const PLOT_X = 40;
const PLOT_STEP = 54;
const PLOT_BASE = 150;
const UNIT = 19;
const px = (n: number) => PLOT_X + (n - 1) * PLOT_STEP;
const py = (relative: number) => PLOT_BASE - relative * UNIT;

/** Chapter 4: measured relative throughput and the fitted USL curves out to six instances. */
function UslScene({ copy, progress }: { copy: Copy; progress: number }) {
  const reach = 1 + 5 * clamp(progress / 0.8);
  const curve = (alpha: number, beta: number) => {
    const points: string[] = [];
    for (let n = 1; n <= reach + 1e-9; n += 0.1)
      points.push(`${px(n).toFixed(1)},${py(relativeCapacity(n, { alpha, beta })).toFixed(1)}`);
    return points.join(" ");
  };
  const series = [
    { fit: FIT_SCALE, color: GROW_COLOR },
    { fit: FIT_SHARED, color: CAP_COLOR },
  ];
  return (
    <Diagram width={WIDTH} height={212} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.usl}
      </Label>
      <line x1={PLOT_X} x2={px(6)} y1={PLOT_BASE} y2={PLOT_BASE} stroke={WIRE} strokeWidth={0.8} />
      <line
        x1={px(1)}
        x2={px(6)}
        y1={py(1)}
        y2={py(6)}
        stroke={FAINT}
        strokeWidth={0.8}
        strokeDasharray="2 2"
      />
      <Label x={px(3) - 6} y={py(3) - 4} anchor="end" size={8.5} mono>
        {copy.ideal}
      </Label>
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <Label key={n} x={px(n)} y={PLOT_BASE + 11} size={8.5} mono tone="on">
          {String(n)}
        </Label>
      ))}
      <Label x={px(6)} y={PLOT_BASE + 23} anchor="end" size={8.5} mono>
        {copy.axisN}
      </Label>
      {series.map(({ fit, color }) => (
        <g key={color}>
          <polyline
            points={curve(fit.alpha, fit.beta)}
            fill="none"
            stroke={color}
            strokeWidth={1.4}
          />
          {fit.measured.map((relative, index) => (
            <circle
              key={index}
              cx={px(index + 1)}
              cy={py(relative)}
              r={3.2}
              fill={PAPER}
              stroke={color}
              strokeWidth={1.4}
            />
          ))}
        </g>
      ))}
      {progress >= 0.8
        ? [
            {
              color: GROW_COLOR,
              tone: "probe" as const,
              text: `${copy.seriesScale}, ${copy.fitScale(FIT_SCALE.beta.toFixed(4))}`,
            },
            {
              color: CAP_COLOR,
              tone: "block" as const,
              text: `${copy.seriesShared}, ${copy.fitShared(
                FIT_SHARED.alpha.toFixed(2),
                FIT_SHARED.beta.toFixed(3),
                FIT_SHARED.peak.toFixed(1),
              )}`,
            },
          ].map((item, index) => (
            <g key={item.color}>
              <line
                x1={X0}
                x2={X0 + 14}
                y1={188 + index * 15}
                y2={188 + index * 15}
                stroke={item.color}
                strokeWidth={1.4}
              />
              <Label
                x={X0 + 20}
                y={191 + index * 15}
                anchor="start"
                size={9}
                mono
                weight={700}
                tone={item.tone}
              >
                {item.text}
              </Label>
            </g>
          ))
        : null}
    </Diagram>
  );
}

const S_BAR_X = 132;
const S_BAR_W = 96;

/** Chapter 5: sessions in memory get lost behind round robin; ip_hash or a shared store keep them. */
function SessionScene({ copy, progress }: { copy: Copy; progress: number }) {
  const shown = Math.min(SESSIONS.length, Math.floor(progress * SESSIONS.length * 1.05));
  return (
    <Diagram width={WIDTH} height={170} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.session}
      </Label>
      {SESSIONS.map((run, index) => {
        const y = 26 + index * 28;
        const total = run.ok + run.unauthorized;
        const okW = (run.ok / total) * S_BAR_W;
        const isShown = index < shown;
        const isSkewed = run.okByInstance.length === 1 && run.name !== "memory-1";
        return (
          <g key={run.name} opacity={isShown ? 1 : 0.25}>
            <Label x={X0} y={y + 8} anchor="start" size={9.5} mono tone="on">
              {copy.sessions[run.name]}
            </Label>
            <rect x={S_BAR_X} y={y} width={S_BAR_W} height={10} fill={GRID} />
            {isShown ? (
              <>
                <rect x={S_BAR_X} y={y} width={okW} height={10} fill={GROW_COLOR} />
                <rect x={S_BAR_X + okW} y={y} width={S_BAR_W - okW} height={10} fill={LOST_COLOR} />
                <Label
                  x={X1}
                  y={y + 8}
                  anchor="end"
                  size={9}
                  mono
                  weight={700}
                  tone={run.unauthorized > 0 ? "fail" : "probe"}
                >
                  {copy.okFail(count(run.ok), count(run.unauthorized))}
                </Label>
                <Label
                  x={S_BAR_X}
                  y={y + 20}
                  anchor="start"
                  size={8}
                  mono
                  tone={isSkewed ? "block" : "idle"}
                >
                  {isSkewed
                    ? `${count(run.okByInstance[0]!)}, ${copy.oneInstance}`
                    : run.okByInstance.map(count).join(" / ")}
                </Label>
              </>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function ScalingScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "vertical") return <VerticalScene copy={copy} progress={progress} />;
  if (scene === "scale") return <ScaleScene copy={copy} progress={progress} />;
  if (scene === "shared") return <SharedScene copy={copy} progress={progress} />;
  if (scene === "usl") return <UslScene copy={copy} progress={progress} />;
  return <SessionScene copy={copy} progress={progress} />;
}
