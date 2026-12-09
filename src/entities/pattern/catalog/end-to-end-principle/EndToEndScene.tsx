import { COPY } from "@/entities/pattern/catalog/end-to-end-principle/copy";
import {
  ACK,
  HOP_PREDICTED_CORRUPT,
  LENGTH,
  MODEL,
  predictedBoth,
  predictedE2e,
  SCENE_TIMING,
  type SceneId,
  SIZES,
  STRATEGIES,
  type StrategyId,
} from "@/entities/pattern/catalog/end-to-end-principle/simulation";
import {
  CHANGED_COLOR,
  CLEAN_COLOR,
  FAIL_COLOR,
  NEUTRAL_COLOR,
  SWAP_AT,
  twoDecimals,
} from "@/entities/pattern/catalog/end-to-end-principle/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, PAPER, ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;

type Copy = (typeof COPY)["ko" | "en"];

const clamp = (value: number) => Math.max(0, Math.min(1, value));

const NODE_X = [30, 103, 176, 249, 322];
const NODE_W = 40;
const PATH_Y = 52;
const nodeAt = (pos: number) => {
  const i = Math.min(NODE_X.length - 2, Math.floor(pos * (NODE_X.length - 1)));
  const f = pos * (NODE_X.length - 1) - i;
  return NODE_X[i]! + f * (NODE_X[i + 1]! - NODE_X[i]!);
};

/** Hosts A and B, gateways G1 to G3, and the links between them. */
function PathNodes({ copy, end }: { copy: Copy; end?: "ok" | "fail" }) {
  return (
    <g>
      {NODE_X.slice(1).map((x, i) => (
        <line
          key={x}
          x1={NODE_X[i]! + NODE_W / 2}
          x2={x - NODE_W / 2}
          y1={PATH_Y}
          y2={PATH_Y}
          stroke={WIRE}
          strokeWidth={1}
        />
      ))}
      {NODE_X.map((x, i) => {
        const isHost = i === 0 || i === NODE_X.length - 1;
        const stroke =
          i === NODE_X.length - 1 && end ? (end === "ok" ? CLEAN_COLOR : FAIL_COLOR) : WIRE;
        return (
          <g key={x}>
            <rect
              x={x - NODE_W / 2}
              y={PATH_Y - 11}
              width={NODE_W}
              height={22}
              rx={4}
              fill={isHost ? ROLE_FILL.service : ROLE_FILL.gate}
              stroke={stroke}
              strokeWidth={end && i === NODE_X.length - 1 ? 1.6 : 0.9}
            />
            <Label x={x} y={PATH_Y} size={9.5} mono tone="on">
              {copy.nodes[i]}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

/** A packet moving from A to B over `progress`, changed once it passes the swapping gateway. */
function Packet({ pos, isSwapping }: { pos: number; isSwapping: boolean }) {
  const isChanged = isSwapping && pos * (NODE_X.length - 1) >= SWAP_AT;
  return (
    <circle
      cx={nodeAt(pos)}
      cy={PATH_Y - 18}
      r={4}
      fill={isChanged ? CHANGED_COLOR : CLEAN_COLOR}
    />
  );
}

/** Chapter 1: CRC checks on every hop pass while a gateway swaps a byte pair. */
function HopScene({ copy, progress }: { copy: Copy; progress: number }) {
  const pos = clamp(progress / 0.6);
  const hopsPassed = Math.floor(pos * (NODE_X.length - 1) + 1e-9);
  const isDone = progress >= 0.7;
  const hop = STRATEGIES.hop;
  return (
    <Diagram width={WIDTH} height={146} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.hop}
      </Label>
      <PathNodes copy={copy} end={isDone ? "fail" : undefined} />
      {NODE_X.slice(1).map((x, i) => (
        <Label
          key={x}
          x={(NODE_X[i]! + x) / 2}
          y={PATH_Y + 20}
          size={8}
          mono
          tone={i < hopsPassed ? "probe" : "idle"}
        >
          {copy.hopOk}
        </Label>
      ))}
      {pos * (NODE_X.length - 1) >= SWAP_AT ? (
        <Label x={NODE_X[SWAP_AT]!} y={PATH_Y + 34} size={8.5} mono weight={700} tone="block">
          {copy.swapped}
        </Label>
      ) : null}
      {progress < 0.66 ? <Packet pos={pos} isSwapping /> : null}
      {isDone ? (
        <g>
          <Label x={X0} y={112} anchor="start" size={9} mono weight={700} tone="probe">
            {copy.resent(hop.hopResends)}
          </Label>
          <Label x={X0} y={130} anchor="start" size={9} mono weight={700} tone="fail">
            {copy.corrupt(hop.corruptDelivered, MODEL.files, HOP_PREDICTED_CORRUPT.toFixed(1))}
          </Label>
        </g>
      ) : null}
    </Diagram>
  );
}

/** Chapter 2: only B checks; a changed copy fails SHA-256 and the whole file goes again. */
function EndScene({ copy, progress }: { copy: Copy; progress: number }) {
  const first = clamp(progress / 0.35);
  const second = clamp((progress - 0.45) / 0.3);
  const isRejected = progress >= 0.35 && progress < 0.45;
  const isDone = progress >= 0.8;
  const e2e = STRATEGIES.e2e;
  const end = progress >= 0.75 ? "ok" : isRejected ? "fail" : undefined;
  return (
    <Diagram width={WIDTH} height={150} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.e2e}
      </Label>
      <PathNodes copy={copy} end={end} />
      {progress < 0.35 ? <Packet pos={first} isSwapping /> : null}
      {progress >= 0.45 && progress < 0.75 ? <Packet pos={second} isSwapping={false} /> : null}
      {end ? (
        <Label
          x={NODE_X[4]!}
          y={PATH_Y + 22}
          anchor="end"
          size={8.5}
          mono
          weight={700}
          tone={end === "ok" ? "probe" : "fail"}
        >
          {end === "ok" ? copy.endOk : copy.endFail}
        </Label>
      ) : null}
      {isDone ? (
        <g>
          <Label x={X0} y={98} anchor="start" size={9} mono weight={700} tone="probe">
            {copy.noneCorrupt}
          </Label>
          <Label x={X0} y={116} anchor="start" size={9} mono weight={700} tone="block">
            {copy.attempts(e2e.attempts, MODEL.files, twoDecimals(e2e.meanAttempts))}
          </Label>
          <Label x={X0} y={134} anchor="start" size={9} mono>
            {copy.linkSends(e2e.linkSends, twoDecimals(e2e.costRatio))}
          </Label>
        </g>
      ) : null}
    </Diagram>
  );
}

const PLOT_LEFT = 40;
const PLOT_RIGHT = 320;
const TOP = 28;
const BASE = 146;
const Y_MAX = 16;
const lx = (n: number) => PLOT_LEFT + ((Math.log2(n) - 2) / 4) * (PLOT_RIGHT - PLOT_LEFT);
const ly = (attempts: number) => BASE - (attempts / Y_MAX) * (BASE - TOP);

/** Chapter 3: attempts per file against file length, measured against the prediction. */
function LengthScene({ copy, progress }: { copy: Copy; progress: number }) {
  const shown = Math.ceil(clamp(progress / 0.7) * SIZES.length);
  const reach = 2 + 4 * clamp((progress - 0.1) / 0.6);
  const isDone = progress >= 0.8;
  const curve = (f: (n: number) => number) => {
    const points: string[] = [];
    for (let e = 2; e <= reach + 1e-9; e += 0.05) {
      const n = 2 ** e;
      points.push(`${lx(n).toFixed(1)},${ly(f(n)).toFixed(1)}`);
    }
    return points.join(" ");
  };
  const last = SIZES.length - 1;
  return (
    <Diagram width={WIDTH} height={216} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.length}
      </Label>
      {[4, 8, 12, 16].map((tick) => (
        <g key={tick}>
          <line
            x1={PLOT_LEFT}
            x2={PLOT_RIGHT}
            y1={ly(tick)}
            y2={ly(tick)}
            stroke={GRID}
            strokeWidth={0.6}
          />
          <Label x={PLOT_LEFT - 5} y={ly(tick)} anchor="end" size={8.5} mono>
            {String(tick)}
          </Label>
        </g>
      ))}
      <line x1={PLOT_LEFT} x2={PLOT_RIGHT} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={0.8} />
      {SIZES.map((n) => (
        <Label key={n} x={lx(n)} y={BASE + 10} size={8.5} mono tone="on">
          {String(n)}
        </Label>
      ))}
      <Label x={PLOT_RIGHT} y={BASE + 22} anchor="end" size={8.5} mono>
        {copy.axis}
      </Label>
      <polyline
        points={curve(predictedE2e)}
        fill="none"
        stroke={CHANGED_COLOR}
        strokeWidth={1.3}
        strokeDasharray="4 2"
      />
      <polyline
        points={curve(predictedBoth)}
        fill="none"
        stroke={CLEAN_COLOR}
        strokeWidth={1.3}
        strokeDasharray="4 2"
      />
      {SIZES.slice(0, shown).map((n, i) => (
        <g key={n}>
          <circle cx={lx(n)} cy={ly(LENGTH.e2e.meanAttempts[i]!)} r={3.2} fill={CHANGED_COLOR} />
          <circle cx={lx(n)} cy={ly(LENGTH.both.meanAttempts[i]!)} r={3.2} fill={CLEAN_COLOR} />
        </g>
      ))}
      {isDone ? (
        <g>
          <circle cx={X0 + 4} cy={186} r={3.2} fill={CHANGED_COLOR} />
          <Label x={X0 + 14} y={186} anchor="start" size={9} mono weight={700} tone="block">
            {copy.lengthLegend.e2e(
              twoDecimals(LENGTH.e2e.meanAttempts[last]!),
              twoDecimals(LENGTH.e2e.predicted[last]!),
            )}
          </Label>
          <circle cx={X0 + 4} cy={202} r={3.2} fill={CLEAN_COLOR} />
          <Label x={X0 + 14} y={202} anchor="start" size={9} mono weight={700} tone="probe">
            {copy.lengthLegend.both(
              twoDecimals(LENGTH.both.meanAttempts[last]!),
              twoDecimals(LENGTH.both.predicted[last]!),
            )}
          </Label>
        </g>
      ) : null}
    </Diagram>
  );
}

const STRATEGY_IDS: readonly StrategyId[] = ["hop", "e2e", "both"];

/** Chapter 4: corrupt files and link sends for the three placements of the check. */
function BothScene({ copy, progress }: { copy: Copy; progress: number }) {
  const barX = 96;
  const costW = 150;
  const maxCost = STRATEGIES.e2e.costRatio;
  return (
    <Diagram width={WIDTH} height={140} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.both}
      </Label>
      {STRATEGY_IDS.map((id, i) => {
        const s = STRATEGIES[id];
        const y = 34 + i * 34;
        const t = clamp((progress - i * 0.22) / 0.3);
        return (
          <g key={id} opacity={t > 0 ? 1 : 0.3}>
            <Label x={X0} y={y + 6} anchor="start" size={9.5} mono tone="on">
              {copy.strategy[id]}
            </Label>
            <rect
              x={barX}
              y={y}
              width={(s.costRatio / maxCost) * costW * t}
              height={12}
              fill={id === "e2e" ? CHANGED_COLOR : NEUTRAL_COLOR}
            />
            {t >= 1 ? (
              <g>
                <Label x={barX} y={y + 22} anchor="start" size={8.5} mono>
                  {copy.cost(twoDecimals(s.costRatio))}
                </Label>
                <Label
                  x={344}
                  y={y + 6}
                  anchor="end"
                  size={9}
                  mono
                  weight={700}
                  tone={s.corruptDelivered > 0 ? "fail" : "probe"}
                >
                  {copy.corruptCount(s.corruptDelivered)}
                </Label>
              </g>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

const ACK_ROWS = ["deliveryAck", "e2eAck", "e2eAckDedup"] as const;

/** Chapter 5: a delivery acknowledgement against an end-to-end one, with and without a file id. */
function AckScene({ copy, progress }: { copy: Copy; progress: number }) {
  return (
    <Diagram width={WIDTH} height={140} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.ack}
      </Label>
      {ACK_ROWS.map((id, i) => {
        const run = ACK[id];
        const y = 38 + i * 34;
        const t = clamp((progress - i * 0.22) / 0.3);
        return (
          <g key={id} opacity={t > 0 ? 1 : 0.3}>
            <rect
              x={X0}
              y={y - 10}
              width={336}
              height={22}
              rx={4}
              fill={PAPER}
              stroke={WIRE}
              strokeWidth={0.8}
            />
            <Label x={X0 + 8} y={y + 1} anchor="start" size={9.5} mono tone="on">
              {copy.ackRow[id]}
            </Label>
            {t >= 1 ? (
              <g>
                <Label
                  x={150}
                  y={y + 1}
                  anchor="start"
                  size={9}
                  mono
                  weight={700}
                  tone={run.lost > 0 ? "fail" : "probe"}
                >
                  {copy.lost(run.lost)}
                </Label>
                <Label
                  x={205}
                  y={y + 1}
                  anchor="start"
                  size={9}
                  mono
                  weight={700}
                  tone={run.duplicates > 0 ? "block" : "probe"}
                >
                  {copy.duplicates(run.duplicates)}
                </Label>
                <Label x={336} y={y + 1} anchor="end" size={9} mono>
                  {copy.sends(run.attempts)}
                </Label>
              </g>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/** One chapter's scene, looping the recorded model run. */
export function EndToEndScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "hop") return <HopScene copy={copy} progress={progress} />;
  if (scene === "e2e") return <EndScene copy={copy} progress={progress} />;
  if (scene === "length") return <LengthScene copy={copy} progress={progress} />;
  if (scene === "both") return <BothScene copy={copy} progress={progress} />;
  return <AckScene copy={copy} progress={progress} />;
}
