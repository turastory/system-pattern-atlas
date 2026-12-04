import { COPY } from "@/entities/pattern/catalog/read-replica/copy";
import { RECORDED } from "@/entities/pattern/catalog/read-replica/recordedRuns";
import {
  failoverRunOf,
  failoverStateAt,
  FAILOVER_STEPS,
  FAILOVER_STEP_MS,
  LOAD_MODEL,
  LOAD_SCENE_MS,
  loadAt,
  lostOf,
  outcomeOf,
  ROUTE_SLOW,
  routeRunOf,
  routeStateAt,
  routeWindow,
  type LoadScene,
  type SceneId,
} from "@/entities/pattern/catalog/read-replica/simulation";
import {
  lagLabel,
  loadTone,
  percent,
  readTone,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/read-replica/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { FAINT, GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
const NW = 84;
const NH = 28;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_600;
const ROUTE = routeRunOf(RECORDED);
const FAILOVER = failoverRunOf(RECORDED);

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene: a load model, a recorded routing case or the recorded failover. */
export function ReadReplicaScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const length =
    scene === "single" || scene === "cost"
      ? LOAD_SCENE_MS
      : scene === "failover"
        ? FAILOVER_STEPS.length * FAILOVER_STEP_MS
        : (routeWindow(ROUTE, scene).to - routeWindow(ROUTE, scene).from) * ROUTE_SLOW;
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const ms = Math.min(time, length);
  const outcome = outcomeOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene === "single" || scene === "cost" ? (
        <LoadView scene={scene} share={ms / length} copy={copy} />
      ) : scene === "failover" ? (
        <FailoverView ms={ms} copy={copy} />
      ) : (
        <RouteView scene={scene} ms={ms} copy={copy} />
      )}
      {ended ? (
        <Label
          x={342}
          y={232}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "fell-back" ? "block" : "fail"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Load model ---------- */

const CLIENT: Point = [40, 112];
const METER = { x: 226, w: 96, h: 10 } as const;

function LoadView({
  scene,
  share,
  copy,
}: {
  readonly scene: LoadScene;
  readonly share: number;
  readonly copy: Copy;
}) {
  const params = LOAD_MODEL[scene];
  const loads = loadAt(params, share);
  const rows = loads.length === 1 ? [112] : [52, 112, 172];
  const reads = Math.round(loads.reduce((sum, load) => sum + load.reads, 0));
  const writes = Math.round(loads[0]?.writes ?? 0);
  return (
    <g>
      <Label x={10} y={14} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.rates(reads, writes)}
      </Label>
      <Label x={342} y={14} anchor="end" size={9}>
        {copy.model}
      </Label>
      {loads.map((load, index) => {
        const y = rows[index] ?? 112;
        const over = load.utilization > 1;
        const writeShare = Math.min(1, load.writes / 100);
        const readShare = Math.min(1 - writeShare, load.reads / 100);
        return (
          <g key={load.name}>
            <Lane
              points={[
                [CLIENT[0] + 30, CLIENT[1] + (y - 112) * 0.15],
                [150 - NW / 2, y],
              ]}
              tone={load.reads > 0 || index === 0 ? (over ? "fail" : "on") : "idle"}
              weight={1.2}
            />
            <Node
              x={150}
              y={y}
              w={NW}
              h={NH}
              radius={6}
              role="store"
              label={load.name}
              fontSize={11}
              {...(over ? { tone: "fail" as const } : {})}
            />
            <rect x={METER.x} y={y - METER.h / 2} width={METER.w} height={METER.h} fill={GRID} />
            <rect
              x={METER.x}
              y={y - METER.h / 2}
              width={METER.w * writeShare}
              height={METER.h}
              fill={toneColor("probe")}
            />
            <rect
              x={METER.x + METER.w * writeShare}
              y={y - METER.h / 2}
              width={METER.w * readShare}
              height={METER.h}
              fill={toneColor(over ? "fail" : "on")}
            />
            <Label
              x={METER.x + METER.w + 4}
              y={y}
              anchor="start"
              size={9}
              tone={loadTone(load.utilization)}
              mono
            >
              {percent(load.utilization)}
            </Label>
          </g>
        );
      })}
      {loads.length > 1
        ? [1, 2].map((index) => (
            <Lane
              key={index}
              points={[
                [150 + NW / 2 - 8, (rows[0] ?? 0) + NH / 2],
                [150 + NW / 2 - 8, (rows[index] ?? 0) - NH / 2],
              ]}
              tone="probe"
              weight={1}
              dashed
            />
          ))
        : null}
      <Node
        x={CLIENT[0]}
        y={CLIENT[1]}
        w={56}
        h={36}
        radius={8}
        role="client"
        glyph="client"
        glyphScale={0.6}
        label={copy.app}
        fontSize={10}
      />
      <rect x={METER.x} y={200} width={8} height={6} fill={toneColor("probe")} />
      <Label x={METER.x + 11} y={203} anchor="start" size={8}>
        {copy.legend.writes}
      </Label>
      <rect x={METER.x} y={212} width={8} height={6} fill={toneColor("on")} />
      <Label x={METER.x + 11} y={215} anchor="start" size={8}>
        {copy.legend.reads}
      </Label>
      <Label x={10} y={232} anchor="start" size={11} weight={600} tone="on">
        {copy.captions[scene]}
      </Label>
    </g>
  );
}

/* ---------- Recorded routing ---------- */

const ROW_Y = { primary: 104, r1: 144, r2: 184 } as const;

function RouteView({
  scene,
  ms,
  copy,
}: {
  readonly scene: "split" | "max-lag";
  readonly ms: number;
  readonly copy: Copy;
}) {
  const window = routeWindow(ROUTE, scene);
  const strip: Strip = { x: 64, w: 272, from: window.from, to: window.to };
  const at = window.from + ms / ROUTE_SLOW;
  const state = routeStateAt(ROUTE, at);
  const shown = state.started.filter((read) => read.at >= window.from);
  const refresh = state.refresh;
  const r2Lag = refresh?.lags.r2;
  const r2Out = r2Lag !== undefined && refresh !== null && r2Lag > refresh.maxLagMs;
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.maxLag(refresh?.maxLagMs ?? 0)}
      </Label>
      <Label x={10} y={36} anchor="start" size={10} mono tone={state.r1Down ? "fail" : "on"}>
        {state.r1Down ? copy.absent("r1") : copy.lag("r1", lagLabel(refresh?.lags.r1 ?? 0))}
      </Label>
      <Label x={10} y={54} anchor="start" size={10} mono tone={r2Out ? "fail" : "on"}>
        {copy.lag("r2", lagLabel(r2Lag ?? 0))}
      </Label>
      {state.latest && state.latest.at >= window.from ? (
        <g>
          <Label
            x={342}
            y={22}
            anchor="end"
            size={13}
            weight={700}
            tone={readTone(state.latest)}
            mono
          >
            {state.latest.node}
          </Label>
          <Label x={342} y={44} anchor="end" size={11} weight={600} tone={readTone(state.latest)}>
            {copy.behind(state.latest.behind)}
          </Label>
        </g>
      ) : null}
      {(["primary", "r1", "r2"] as const).map((row) => {
        const out = (row === "r1" && state.r1Down) || (row === "r2" && r2Out);
        return (
          <g key={row}>
            <Label
              x={strip.x - 8}
              y={ROW_Y[row]}
              anchor="end"
              size={10}
              mono
              tone={out ? "fail" : "idle"}
            >
              {row}
            </Label>
            <line
              x1={strip.x}
              x2={strip.x + strip.w}
              y1={ROW_Y[row]}
              y2={ROW_Y[row]}
              stroke={out ? toneColor("fail") : GRID}
              strokeWidth={1}
              strokeDasharray={out ? "4 3" : undefined}
            />
          </g>
        );
      })}
      {shown.map((read) => (
        <circle
          key={`${read.phase}-${read.at}`}
          cx={stripX(strip, read.at)}
          cy={ROW_Y[read.node]}
          r={4}
          fill={toneColor(readTone(read))}
        />
      ))}
      <line
        x1={stripX(strip, at)}
        x2={stripX(strip, at)}
        y1={ROW_Y.primary - 14}
        y2={ROW_Y.r2 + 14}
        stroke={FAINT}
        strokeWidth={0.8}
      />
      {[window.from, window.to].map((tick, index) => (
        <Label
          key={tick}
          x={stripX(strip, tick)}
          y={206}
          anchor={index === 0 ? "start" : "end"}
          size={8}
          mono
        >
          {`${(tick / 1000).toFixed(1)}s`}
        </Label>
      ))}
      <Label x={10} y={232} anchor="start" size={11} weight={600} tone="on">
        {state.r1Down ? copy.absent("r1") : copy.captions[scene]}
      </Label>
    </g>
  );
}

/* ---------- Recorded failover ---------- */

const PRIMARY: Point = [76, 112];
const R1: Point = [262, 62];
const R2: Point = [262, 160];

function FailoverView({ ms, copy }: { readonly ms: number; readonly copy: Copy }) {
  const state = failoverStateAt(FAILOVER, ms);
  const promoted = (node: "r1" | "r2") => state.promoted.includes(node);
  const lostR1 = promoted("r1") ? lostOf(FAILOVER, "r1") : 0;
  return (
    <g>
      <Lane
        points={[
          [PRIMARY[0] + NW / 2, PRIMARY[1] - 6],
          [R1[0] - NW / 2, R1[1]],
        ]}
        tone={!state.primaryAlive ? "idle" : state.r1Receiving ? "on" : "fail"}
        weight={1.3}
        dashed
      />
      <Lane
        points={[
          [PRIMARY[0] + NW / 2, PRIMARY[1] + 6],
          [R2[0] - NW / 2, R2[1]],
        ]}
        tone={state.primaryAlive ? "on" : "idle"}
        weight={1.3}
        dashed
      />
      {!state.r1Receiving && state.primaryAlive ? (
        <Label x={150} y={56} size={9} tone="fail">
          {copy.detached}
        </Label>
      ) : null}
      <Node
        x={PRIMARY[0]}
        y={PRIMARY[1]}
        w={NW}
        h={NH + 8}
        radius={6}
        role="store"
        label={state.counts.primary === null ? "primary" : `primary ${state.counts.primary}`}
        fontSize={11}
        {...(state.primaryAlive ? {} : { tone: "fail" as const })}
      />
      {state.primaryAlive ? null : (
        <Label x={PRIMARY[0]} y={PRIMARY[1] + 30} size={9} weight={600} tone="fail">
          {copy.stopped}
        </Label>
      )}
      {(
        [
          ["r1", R1],
          ["r2", R2],
        ] as const
      ).map(([name, point]) => (
        <g key={name}>
          <Node
            x={point[0]}
            y={point[1]}
            w={NW}
            h={NH + 8}
            radius={6}
            role="store"
            label={`${name} ${state.counts[name] ?? ""}`}
            fontSize={11}
            {...(name === "r1" && lostR1 > 0 ? { tone: "fail" as const } : {})}
          />
          {promoted(name) ? (
            <Label x={point[0]} y={point[1] + 30} size={9} weight={600} tone="on">
              {copy.promoted}
            </Label>
          ) : name === "r2" ? (
            <Label x={point[0]} y={point[1] + 30} size={9}>
              {copy.delayed}
            </Label>
          ) : null}
        </g>
      ))}
      {lostR1 > 0 ? (
        <Label x={R1[0]} y={R1[1] - 30} size={12} weight={700} tone="fail">
          {copy.lost(lostR1)}
        </Label>
      ) : null}
      <Label x={10} y={232} anchor="start" size={11} weight={600} tone="on">
        {copy.steps[state.step]}
      </Label>
    </g>
  );
}
