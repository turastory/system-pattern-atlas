import { COPY } from "@/entities/pattern/catalog/fencing-token/copy";
import {
  grantsShown,
  LEASE_MS,
  LOCK_SCENES,
  runTimeAt,
  SCENE_TIMING,
  TOKEN_SOURCES,
  type LockSceneId,
  type SceneId,
} from "@/entities/pattern/catalog/fencing-token/simulation";
import {
  overwrites,
  spanLabel,
  timeX,
  writeTone,
} from "@/entities/pattern/catalog/fencing-token/stage";
import { clampCenter, textWidth } from "@/entities/pattern/catalog/network-partition/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { FAINT, STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 238;
const X0 = 62;
const X1 = 340;
const LANE_Y = { A: 52, B: 104, store: 150 } as const;
const AXIS_Y = 180;
const MARK_Y = 206;
const FOOT_Y = 228;
const LABEL_SIZE = 10;

/** One chapter's scene: a recorded lock run, or the tokens each source handed out. */
export function FencingTokenScene({ scene }: { readonly scene: SceneId }) {
  return scene === "tokens" ? <TokensScene /> : <LockRunScene id={scene} />;
}

function LockRunScene({ id }: { readonly id: LockSceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const scene = LOCK_SCENES[id];
  const now = runTimeAt(scene, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const x = (at: number) => timeX(scene, at, X0, X1);
  const refusedA = !scene.clients[0].write.applied;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>

      {scene.clients.map((client) => {
        if (now < client.acquiredAt) return null;
        const y = LANE_Y[client.id];
        const from = x(client.acquiredAt);
        const leaseEnd = client.id === "A" ? client.acquiredAt + LEASE_MS : scene.endMs;
        const to = Math.max(from + 1, x(Math.min(now, leaseEnd)));
        const leaseWidth = textWidth(copy.lease, 9);
        return (
          <g key={`lease-${client.id}`}>
            <rect
              x={from}
              y={y + 9}
              width={to - from}
              height={4}
              fill={STATE.probe.soft}
              stroke={STATE.probe.strong}
              strokeWidth={0.8}
            />
            <Label
              x={clampCenter(from + leaseWidth / 2 + 1, leaseWidth, X0 - 2, WIDTH - 4)}
              y={y + 22}
              size={9}
              tone="probe"
              weight={600}
            >
              {copy.lease}
            </Label>
          </g>
        );
      })}

      {scene.clients.map((client) => {
        const stop = client.stopped;
        if (!stop || now < stop.from) return null;
        const y = LANE_Y[client.id];
        const from = x(stop.from);
        const to = Math.max(from + 1, x(Math.min(now, stop.to)));
        const width = textWidth(copy.stopped, 9);
        return (
          <g key={`stop-${client.id}`}>
            <rect
              x={from}
              y={y - 8}
              width={to - from}
              height={16}
              fill={STATE.block.soft}
              stroke={STATE.block.strong}
              strokeWidth={0.8}
              strokeDasharray="3 2"
              opacity={0.7}
            />
            <Label
              x={clampCenter((x(stop.from) + x(stop.to)) / 2, width, X0 + 40, X1)}
              y={y + 22}
              size={9}
              tone="block"
            >
              {copy.stopped}
            </Label>
          </g>
        );
      })}

      {(["A", "B", "store"] as const).map((lane) => (
        <TxLane
          key={lane}
          x={8}
          y={LANE_Y[lane]}
          w={X1 - 8}
          label={lane === "store" ? scene.store : lane}
          role={lane === "store" ? "store" : "client"}
          chipWidth={48}
          fontSize={10}
        />
      ))}

      {scene.clients.map((client) => {
        if (now < client.acquiredAt) return null;
        const y = LANE_Y[client.id];
        const text = copy.token(client.token);
        return (
          <g key={`token-${client.id}`}>
            <line
              x1={x(client.acquiredAt)}
              x2={x(client.acquiredAt)}
              y1={y - 6}
              y2={y + 6}
              stroke={toneColor("on")}
              strokeWidth={1.4}
            />
            <Label
              x={clampCenter(x(client.acquiredAt), textWidth(text, LABEL_SIZE), X0, X1)}
              y={y - 15}
              size={LABEL_SIZE}
              mono
              weight={650}
            >
              {text}
            </Label>
          </g>
        );
      })}

      {scene.clients.map((client, index) => {
        const write = client.write;
        if (now < write.at) return null;
        const tone = writeTone(write, overwrites(scene, index as 0 | 1));
        const at = x(write.at);
        const text = write.applied ? client.id : `${client.id} ${copy.refused}`;
        const width = textWidth(text, LABEL_SIZE);
        return (
          <g key={`write-${client.id}`}>
            <rect
              x={at - 4}
              y={LANE_Y.store - 5}
              width={8}
              height={10}
              rx={2}
              fill={tone === "on" ? "white" : STATE[tone].soft}
              stroke={toneColor(tone)}
              strokeWidth={1.4}
            />
            <Label
              x={clampCenter(at, width, X0, X1)}
              y={LANE_Y.store + 16}
              size={LABEL_SIZE}
              mono
              weight={650}
              tone={tone}
            >
              {text}
            </Label>
          </g>
        );
      })}

      {!ended ? (
        <line
          x1={x(now)}
          x2={x(now)}
          y1={AXIS_Y - 6}
          y2={AXIS_Y}
          stroke={FAINT}
          strokeWidth={1.6}
        />
      ) : null}
      <line x1={X0} x2={X1} y1={AXIS_Y} y2={AXIS_Y} stroke={WIRE} strokeWidth={1} />
      <Label x={X0} y={AXIS_Y + 12} size={9} mono>
        0
      </Label>
      <Label x={X1} y={AXIS_Y + 12} anchor="end" size={9} mono>
        {copy.span(spanLabel(scene))}
      </Label>
      {ended ? (
        <g>
          <Label
            x={8}
            y={MARK_Y}
            anchor="start"
            size={LABEL_SIZE}
            weight={650}
            tone={scene.finalBody === "A" ? "fail" : "on"}
          >
            {copy.final(scene.finalBody, scene.finalFence)}
          </Label>
          <Label
            x={WIDTH - 8}
            y={FOOT_Y}
            anchor="end"
            size={11.5}
            weight={700}
            tone={refusedA ? "probe" : "fail"}
          >
            {copy.outcome[id]}
          </Label>
        </g>
      ) : null}
    </Diagram>
  );
}

const SOURCE_Y = [62, 112, 162] as const;
const GRANT_X = [150, 222, 294] as const;

/** The tokens of each source, revealed grant by grant. */
function TokensScene() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const shown = grantsShown(elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header.tokens}
      </Label>
      {TOKEN_SOURCES.map((source, row) => {
        const y = SOURCE_Y[row]!;
        return (
          <g key={source.id}>
            <Label x={8} y={y} anchor="start" size={10.5} weight={650}>
              {copy.source[source.id]}
            </Label>
            <line x1={118} x2={X1} y1={y + 16} y2={y + 16} stroke={WIRE} strokeWidth={1} />
            {source.grants.slice(0, shown).map((grant, index) => {
              const gx = GRANT_X[index]!;
              const refused = grant.token === undefined;
              return (
                <g key={`${source.id}-${index}`}>
                  <rect
                    x={gx - 30}
                    y={y - 12}
                    width={60}
                    height={24}
                    rx={6}
                    fill={refused ? STATE.block.soft : "white"}
                    stroke={refused ? STATE.block.strong : toneColor("on")}
                    strokeWidth={1.2}
                  />
                  <Label x={gx} y={y} size={10.5} mono weight={650} tone={refused ? "block" : "on"}>
                    {`${grant.holder} ${grant.token ?? "NULL"}`}
                  </Label>
                </g>
              );
            })}
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 8} y={FOOT_Y} anchor="end" size={11.5} weight={700} tone="probe">
          {copy.outcome.tokens}
        </Label>
      ) : null}
    </Diagram>
  );
}
