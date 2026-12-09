import { COPY } from "@/entities/pattern/catalog/no-timeout/copy";
import { PoolRows } from "@/entities/pattern/catalog/no-timeout/PoolRows";
import { RECORDED } from "@/entities/pattern/catalog/no-timeout/recordedRuns";
import {
  GRPC_AXIS_MS,
  GRPC_TIMEOUT_MS,
  POOL_AXIS_MS,
  replayPool,
  SCENE_TIMING,
  type SceneId,
} from "@/entities/pattern/catalog/no-timeout/simulation";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, STATE } from "@/shared/sim/palette";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;

type Copy = (typeof COPY)["ko" | "en"];

/** Chapter 1: 100 callers to a dependency that never answers, each a cell turning amber. */
function OpenScene({ copy, progress }: { copy: Copy; progress: number }) {
  const { callers } = RECORDED.config;
  const none = RECORDED.open.none;
  const started = Math.min(callers, Math.floor((progress / 0.7) * callers));
  const rows = 10;
  const perRow = callers / rows;
  return (
    <Diagram width={WIDTH} height={196} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.open}
      </Label>
      {Array.from({ length: rows }, (_, r) => (
        <Cells
          key={r}
          x={56}
          y={26 + r * 13}
          w={240}
          h={10}
          slots={perRow}
          tones={Array.from({ length: perRow }, (_, i): Tone =>
            r * perRow + i < started ? "block" : "idle",
          )}
        />
      ))}
      {progress >= 0.8 ? (
        <Label x={X0} y={170 + 12} anchor="start" size={9.5} mono weight={700} tone="block">
          {copy.open(none.inFlight, none.serverConns, none.goroutinesAdded)}
        </Label>
      ) : null}
    </Diagram>
  );
}

const T0 = 62;
const T1 = 340;
const ROW_Y = 44;
const ROW_H = 13;

/** Chapters 2 and 3: the pool's ten workers over virtual time. */
function PoolScene({
  copy,
  progress,
  isTimeout,
}: {
  copy: Copy;
  progress: number;
  isTimeout: boolean;
}) {
  const report = replayPool(isTimeout ? "clientTimeout" : "none");
  const recorded = RECORDED.pool[isTimeout ? "clientTimeout" : "none"];
  const nowMs = Math.min(1, progress / 0.85) * POOL_AXIS_MS;
  const isDone = progress >= 0.85;
  const { workers } = RECORDED.config;
  const bottom = ROW_Y + workers * ROW_H;
  return (
    <Diagram width={WIDTH} height={bottom + 22} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header[isTimeout ? "timeout" : "pool"]}
      </Label>
      <Label x={X0} y={27} anchor="start" size={9}>
        {copy.legend}
      </Label>
      {Array.from({ length: workers }, (_, w) => (
        <Label key={w} x={X0} y={ROW_Y + w * ROW_H + 3} anchor="start" size={8.5} mono>
          {copy.worker(w + 1)}
        </Label>
      ))}
      <PoolRows
        runs={report.runs}
        workers={workers}
        nowMs={nowMs}
        axisMs={POOL_AXIS_MS}
        x0={T0}
        x1={T1}
        y0={ROW_Y}
        rowH={ROW_H}
        stroke={2.2}
      />
      {isDone ? (
        <Label
          x={X0}
          y={bottom + 10}
          anchor="start"
          size={9.5}
          mono
          weight={700}
          tone={isTimeout ? "on" : "block"}
        >
          {isTimeout
            ? copy.timedOutPool(recorded.ok, recorded.timedOut)
            : copy.pool(recorded.ok, recorded.inFlight, recorded.notStarted)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/** Chapter 4: one call with the service config's timeout, one without. */
function GrpcScene({ copy, progress }: { copy: Copy; progress: number }) {
  const nowMs = Math.min(1, progress / 0.85) * GRPC_AXIS_MS;
  const x = (ms: number) => 126 + (Math.min(ms, GRPC_AXIS_MS) / GRPC_AXIS_MS) * 116;
  const isCut = nowMs >= GRPC_TIMEOUT_MS;
  const isDone = progress >= 0.85;
  return (
    <Diagram width={WIDTH} height={116} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.grpc}
      </Label>
      <line
        x1={x(GRPC_TIMEOUT_MS)}
        x2={x(GRPC_TIMEOUT_MS)}
        y1={32}
        y2={92}
        stroke={GRID}
        strokeWidth={1}
      />
      <Label x={x(GRPC_TIMEOUT_MS)} y={106} size={9} mono>
        {copy.tick}
      </Label>
      <Label x={X0} y={48} anchor="start" size={9} mono tone="on">
        {copy.withConfig}
      </Label>
      <line
        x1={x(0)}
        x2={x(Math.min(nowMs, GRPC_TIMEOUT_MS))}
        y1={45}
        y2={45}
        stroke={STATE.block.strong}
        strokeWidth={2.4}
        strokeDasharray="3 2"
      />
      {isCut ? (
        <>
          <line
            x1={x(GRPC_TIMEOUT_MS)}
            x2={x(GRPC_TIMEOUT_MS)}
            y1={39}
            y2={51}
            stroke={STATE.fail.strong}
            strokeWidth={2.4}
          />
          <Label x={X1} y={48} anchor="end" size={9} mono weight={700} tone="fail">
            {copy.deadline}
          </Label>
        </>
      ) : null}
      <Label x={X0} y={80} anchor="start" size={9} mono tone="on">
        {copy.withoutConfig}
      </Label>
      <line
        x1={x(0)}
        x2={x(nowMs)}
        y1={77}
        y2={77}
        stroke={STATE.block.strong}
        strokeWidth={2.4}
        strokeDasharray="3 2"
      />
      {isDone ? (
        <Label x={X1} y={80} anchor="end" size={9} mono weight={700} tone="block">
          {copy.waiting}
        </Label>
      ) : null}
      <line x1={x(0)} x2={x(0)} y1={36} y2={86} stroke={INK} strokeWidth={1} />
    </Diagram>
  );
}

/** One chapter's scene, looping. */
export function NoTimeoutScene({ scene }: { scene: SceneId }) {
  const copy = COPY[useLocale()];
  const period = SCENE_TIMING.playMs + SCENE_TIMING.holdMs;
  const elapsed = useLoopTime(period, SCENE_TIMING.playMs + 50);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "open") return <OpenScene copy={copy} progress={progress} />;
  if (scene === "grpc") return <GrpcScene copy={copy} progress={progress} />;
  return <PoolScene copy={copy} progress={progress} isTimeout={scene === "timeout"} />;
}
