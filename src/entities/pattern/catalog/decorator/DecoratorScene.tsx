import { COPY } from "@/entities/pattern/catalog/decorator/copy";
import { RECORDED } from "@/entities/pattern/catalog/decorator/recordedRuns";
import {
  attemptsOf,
  comboTypes,
  LAYERS,
  nsPerLayer,
  type SceneId,
} from "@/entities/pattern/catalog/decorator/simulation";
import { gridCell, grown, litCount } from "@/entities/pattern/catalog/decorator/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];
interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

/** One chapter's scene, looping with no controls. */
export function DecoratorScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const props = { copy, share, ended: time >= LOOP_MS };
  switch (scene) {
    case "combo":
      return <ComboScene {...props} />;
    case "explode":
      return <ExplodeScene {...props} />;
    case "wrap":
      return <WrapScene {...props} />;
    case "order":
      return <OrderScene {...props} />;
    case "timeout":
      return <TimeoutScene {...props} />;
    case "bench":
      return <BenchScene {...props} />;
  }
}

function Box({
  x,
  y,
  w,
  h,
  role = "service",
  tone,
  rx = 4,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly role?: keyof typeof ROLE_FILL;
  readonly tone?: Tone;
  readonly rx?: number;
}) {
  const state = tone === "fail" || tone === "block" || tone === "probe";
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={rx}
      fill={state ? toneColor(tone) : ROLE_FILL[role]}
      fillOpacity={state ? 0.16 : 1}
      stroke={state ? toneColor(tone) : INK}
      strokeWidth={state ? 1.4 : 0.9}
    />
  );
}

const GRID = { cols: 3, w: 108, h: 20, gap: 6, x: 8, y: 30 };

/** A grid of type cells in fixed slots; cells not `shown` yet are left out. */
function TypeCells({
  names,
  shown,
  toneOf,
}: {
  readonly names: readonly string[];
  readonly shown: (index: number) => boolean;
  readonly toneOf: (index: number) => Tone;
}) {
  return (
    <g>
      {names.map((name, index) => {
        if (!shown(index)) return null;
        const { x, y } = gridCell(index, GRID);
        return (
          <g key={name}>
            <Box x={x} y={y} w={GRID.w} h={GRID.h} role="worker" tone={toneOf(index)} />
            <Label x={x + GRID.w / 2} y={y + GRID.h / 2} size={8} mono tone="on">
              {name}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

/* ---------- Chapter 1: one type per combination of three features ---------- */

function ComboScene({ copy, share, ended }: SceneProps) {
  const { n3 } = RECORDED.combo;
  const names = comboTypes(n3.features);
  const height = 136;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={9.5} weight={600} tone="on">
        {copy.features("Log, Retry, Auth")}
      </Label>
      <TypeCells
        names={names}
        shown={(index) => index < litCount(names.length, share)}
        toneOf={() => "block"}
      />
      {ended ? (
        <Label x={WIDTH - 8} y={height - 12} anchor="end" size={11} weight={700} tone="block">
          {copy.comboSummary(n3.types, n3.sitesPerFeature)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: a fourth feature doubles the types ---------- */

function ExplodeScene({ copy, share, ended }: SceneProps) {
  const { n3, n4 } = RECORDED.combo;
  const names = comboTypes(n4.features);
  const old = new Set(comboTypes(n3.features));
  const fresh = names.filter((name) => !old.has(name));
  const lit = litCount(fresh.length, share);
  const height = 196;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={9.5} weight={600} tone="on">
        {copy.features("Log, Metrics, Retry, Auth")}
      </Label>
      {lit > 0 ? (
        <Label x={WIDTH - 8} y={14} anchor="end" size={9.5} weight={700} tone="fail" mono>
          {copy.addFeature}
        </Label>
      ) : null}
      <TypeCells
        names={names}
        shown={(index) => {
          const name = names[index] ?? "";
          return old.has(name) || fresh.indexOf(name) < lit;
        }}
        toneOf={(index) => (old.has(names[index] ?? "") ? "idle" : "fail")}
      />
      {ended ? (
        <Label x={WIDTH - 8} y={height - 12} anchor="end" size={11} weight={700} tone="fail">
          {copy.explodeSummary(n3.types, n4.types, n4.lines)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: decorators around one transport ---------- */

function WrapScene({ copy, share, ended }: SceneProps) {
  const rings = [...LAYERS, copy.base];
  // The request passes every ring inward, then the response passes them outward.
  const steps = rings.length * 2 - 1;
  const step = litCount(steps, share) - 1;
  const depth = step < 0 ? -1 : step < rings.length ? step : steps - 1 - step;
  const height = 214;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {rings.map((name, index) => {
        const x = 10 + index * 20;
        const y = 8 + index * 18;
        const w = WIDTH - 20 - index * 40;
        const h = 180 - index * 36;
        const base = index === rings.length - 1;
        const active = index === depth;
        return (
          <g key={name}>
            <Box
              x={x}
              y={y}
              w={w}
              h={h}
              rx={8}
              role={base ? "store" : "gate"}
              tone={active ? "probe" : undefined}
            />
            <Label x={x + 8} y={y + 10} anchor="start" size={8.5} mono weight={600} tone="on">
              {name}
            </Label>
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 8} y={height - 14} anchor="end" size={11} weight={700} tone="probe">
          {copy.wrapSummary(RECORDED.chain.types)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: the order of the layers changes the result ---------- */

/** A strip of `total` small cells, the first `filled` in `tone` once lit. */
function Strip({
  x,
  y,
  total,
  filled,
  lit,
  tone,
  width,
}: {
  readonly x: number;
  readonly y: number;
  readonly total: number;
  readonly filled: number;
  readonly lit: number;
  readonly tone: Tone;
  readonly width: number;
}) {
  const cell = width / total;
  return (
    <g>
      {Array.from({ length: total }, (_, index) => {
        const on = index < Math.min(filled, lit);
        return (
          <rect
            key={index}
            x={x + index * cell}
            y={y}
            width={cell - 1.5}
            height={10}
            rx={1.5}
            fill={on ? toneColor(tone) : "none"}
            fillOpacity={on ? 0.5 : 1}
            stroke={on ? toneColor(tone) : WIRE}
            strokeWidth={0.8}
          />
        );
      })}
    </g>
  );
}

function OrderScene({ copy, share, ended }: SceneProps) {
  const { calls, logAuth, metricsRetry } = RECORDED.order;
  const rows = [
    { name: copy.logRows[0], total: calls, filled: logAuth.loggingOutside, tone: "fail" as Tone },
    { name: copy.logRows[1], total: calls, filled: logAuth.loggingInside, tone: "fail" as Tone },
    {
      name: copy.metricsRows[0],
      total: metricsRetry.outside.attempts,
      filled: metricsRetry.outside.counted,
      tone: "block" as Tone,
    },
    {
      name: copy.metricsRows[1],
      total: metricsRetry.inside.attempts,
      filled: metricsRetry.inside.counted,
      tone: "block" as Tone,
    },
  ];
  const lit = Math.round(grown(share) * metricsRetry.inside.attempts);
  const height = 220;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {rows.map((row, index) => {
        const top = 8 + index * 50 + (index >= 2 ? 8 : 0);
        const result =
          index < 2
            ? copy.leaks(row.filled, calls)
            : copy.counted(row.filled, metricsRetry.inside.attempts);
        return (
          <g key={row.name}>
            <Label x={8} y={top + 6} anchor="start" size={9} mono weight={600} tone="on">
              {row.name}
            </Label>
            <Strip
              x={8}
              y={top + 16}
              total={row.total}
              filled={row.filled}
              lit={Math.ceil((lit * row.total) / metricsRetry.inside.attempts)}
              tone={row.tone}
              width={WIDTH - 16}
            />
            {ended ? (
              <Label
                x={WIDTH - 8}
                y={top + 6}
                anchor="end"
                size={9}
                weight={700}
                tone={row.filled > 0 && index < 2 ? "fail" : row.filled > calls ? "block" : "on"}
              >
                {result}
              </Label>
            ) : null}
          </g>
        );
      })}
      <path d={`M8 108H${WIDTH - 8}`} stroke={WIRE} strokeWidth={0.8} strokeDasharray="3 3" />
    </Diagram>
  );
}

/* ---------- Chapter 5: retry and timeout in either order ---------- */

function TimeoutScene({ copy, share, ended }: SceneProps) {
  const left = 8;
  const right = WIDTH - 8;
  const axisMax = 220;
  const xOf = (ms: number) => left + (ms / axisMax) * (right - left);
  const now = grown(share) * axisMax;
  const height = 176;
  const rows = [
    { name: copy.timeoutRows[0], run: RECORDED.order.retryTimeout.timeoutOutside },
    { name: copy.timeoutRows[1], run: RECORDED.order.retryTimeout.retryOutside },
  ];
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <path
        d={`M${xOf(100)} 14V150`}
        stroke={toneColor("block")}
        strokeWidth={1}
        strokeDasharray="3 3"
      />
      <Label x={xOf(100) + 4} y={160} anchor="start" size={8.5} mono tone="block">
        {copy.budget}
      </Label>
      {rows.map((row, index) => {
        const top = 18 + index * 66;
        const attempts = attemptsOf(index === 0 ? "timeoutOutside" : "retryOutside");
        const ok = row.run.outcome === "status_200";
        return (
          <g key={row.name}>
            <Label x={left} y={top} anchor="start" size={9} mono weight={600} tone="on">
              {row.name}
            </Label>
            {attempts.map((attempt) => {
              if (now <= attempt.start) return null;
              const end = Math.min(now, attempt.end);
              const done = now >= attempt.end;
              const tone: Tone = !done ? "on" : attempt.result === "ok" ? "probe" : "fail";
              return (
                <rect
                  key={attempt.start}
                  x={xOf(attempt.start) + 1}
                  y={top + 12}
                  width={Math.max(2, xOf(end) - xOf(attempt.start) - 2)}
                  height={16}
                  rx={3}
                  fill={toneColor(tone)}
                  fillOpacity={0.25}
                  stroke={toneColor(tone)}
                />
              );
            })}
            {ended ? (
              <Label
                x={right}
                y={top + 42}
                anchor="end"
                size={10}
                weight={700}
                tone={ok ? "probe" : "fail"}
              >
                {copy.timeoutResult(row.run.attempts, ok, row.run.medianMs)}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/* ---------- Chapter 6: what a layer costs ---------- */

function Bar({
  y,
  label,
  ns,
  max,
  share,
  tone,
  note,
}: {
  readonly y: number;
  readonly label: string;
  readonly ns: number;
  readonly max: number;
  readonly share: number;
  readonly tone: Tone;
  readonly note?: string;
}) {
  const x = 78;
  const full = 150;
  const w = (ns / max) * full * grown(share);
  return (
    <g>
      <Label x={x - 6} y={y + 6} anchor="end" size={8.5} tone="on">
        {label}
      </Label>
      <rect
        x={x}
        y={y}
        width={w}
        height={12}
        rx={2}
        fill={toneColor(tone)}
        fillOpacity={0.3}
        stroke={toneColor(tone)}
      />
      {w > 0 ? (
        <Label x={x + w + 5} y={y + 6} anchor="start" size={8.5} mono weight={700} tone="on">
          {note ? `${ns} ns, ${note}` : `${ns} ns`}
        </Label>
      ) : null}
    </g>
  );
}

function BenchScene({ copy, share, ended }: SceneProps) {
  const { layers, each, stack } = RECORDED.bench;
  const passMax = Math.max(...layers.map((row) => row.ns));
  const workRows = [
    { label: "Logging", ...each.logging },
    { label: "Metrics", ...each.metrics },
    { label: "Retry", ...each.retry },
    { label: "Auth", ...each.auth },
    { label: copy.stack, ...stack },
  ];
  const height = 252;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={9.5} weight={600} tone="on">
        {copy.passTitle}
      </Label>
      {layers.map((row, index) => (
        <Bar
          key={row.layers}
          y={20 + index * 16}
          label={copy.layers(row.layers)}
          ns={row.ns}
          max={passMax}
          share={share}
          tone="on"
        />
      ))}
      <path d={`M8 106H${WIDTH - 8}`} stroke={WIRE} strokeWidth={0.8} strokeDasharray="3 3" />
      <Label x={8} y={118} anchor="start" size={9.5} weight={600} tone="on">
        {copy.eachTitle}
      </Label>
      {workRows.map((row, index) => (
        <Bar
          key={row.label}
          y={128 + index * 16}
          label={row.label}
          ns={row.ns}
          max={stack.ns}
          share={share}
          tone={row.allocs > 0 ? "block" : "on"}
          note={copy.allocs(row.allocs)}
        />
      ))}
      {ended ? (
        <Label x={WIDTH - 8} y={height - 12} anchor="end" size={11} weight={700} tone="block">
          {copy.benchSummary(nsPerLayer())}
        </Label>
      ) : null}
    </Diagram>
  );
}
