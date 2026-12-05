import { COPY } from "@/entities/pattern/catalog/bad-config-push/copy";
import {
  failedSeries,
  maxFailed,
  TIMING,
  waveStart,
} from "@/entities/pattern/catalog/bad-config-push/simulation";
import {
  phaseText,
  serverXs,
  statusTone,
  versionOf,
} from "@/entities/pattern/catalog/bad-config-push/stage";
import { replayScene, type PushScene } from "@/entities/pattern/catalog/bad-config-push/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 214;
const Y = 64;
const STORE = { x: 34, w: 50, h: 40 } as const;
const SERVER = { w: 14, h: 26, step: 18, gap: 12 } as const;
const ROW_X0 = 104;
const LANE: Point[] = [
  [STORE.x + STORE.w / 2 + 2, Y],
  [ROW_X0 - SERVER.w / 2 - 4, Y],
];
const CHART = { x: 34, w: 306, top: 132, bottom: 172 } as const;
const STEP_MS = 100;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One fixed run of the push model, looping with no controls: the config store, the fleet in
 * its waves (red when failed, blue when it refused the config), each server's version, and the
 * number of failed servers over the run. The caption names the push phase; the ending gives
 * the outcome.
 */
export function BadConfigPushScene({ scene }: { readonly scene: PushScene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const state = replayScene(scene, time);
  const ended = time >= scene.runMs;
  const { params } = scene;
  const xs = serverXs(params.waves, { x0: ROW_X0, step: SERVER.step, gap: SERVER.gap });
  const total = params.nodes;

  const sending = state.phase.kind === "pushing";
  const firstOfWave = (wave: number) =>
    params.waves.slice(0, wave).reduce((sum, size) => sum + size, 0);
  const waveLabels = params.waves.map((size, wave) => {
    const from = xs[firstOfWave(wave)] ?? 0;
    const to = xs[firstOfWave(wave) + size - 1] ?? from;
    const text = params.waves.length === 1 ? copy.allAtOnce : copy.wave(wave + 1, size);
    const active = state.now >= waveStart(params, wave) && state.now >= TIMING.pushAtMs;
    return { x: (from + to) / 2, text, active };
  });

  const series = failedSeries(params, Math.min(state.now, scene.runMs), STEP_MS);
  const x = (ms: number) => CHART.x + (ms / scene.runMs) * CHART.w;
  const y = (count: number) => CHART.bottom - (count / total) * (CHART.bottom - CHART.top);
  const line = series
    .map((count, index) => `${index === 0 ? "M" : "L"}${x(index * STEP_MS)} ${y(count)}`)
    .join("");

  const outcome = (() => {
    if (state.rejected > 0) return { text: copy.outcome.rejected(state.rejected), tone: "probe" };
    if (state.failed > 0) return { text: copy.outcome.failed(state.failed, total), tone: "fail" };
    if (state.phase.kind === "rolledBack")
      return { text: copy.outcome.contained(maxFailed(params, scene.runMs)), tone: "on" };
    return { text: copy.outcome.updated(state.updated, total), tone: "on" };
  })() satisfies { text: string; tone: "on" | "fail" | "probe" };

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Lane points={LANE} tone={sending ? "on" : "idle"} weight={1.4} />
      {sending
        ? [0, 0.5].map((offset) => (
            <Packet
              key={offset}
              points={LANE}
              t={(state.now / 500 + offset) % 1}
              tone={params.change === "good" ? "on" : "block"}
              r={3}
            />
          ))
        : null}
      <Node
        x={STORE.x}
        y={Y}
        w={STORE.w}
        h={STORE.h}
        radius={7}
        role="store"
        glyph="database"
        glyphScale={0.7}
        label={copy.store}
        fontSize={10}
      />
      {waveLabels.map((wave) => (
        <Label
          key={wave.x}
          x={wave.x}
          y={Y - SERVER.h / 2 - 10}
          size={9}
          tone={wave.active ? "on" : "idle"}
        >
          {wave.text}
        </Label>
      ))}
      {state.nodes.map((node) => {
        const nodeX = xs[node.index] ?? 0;
        const tone = statusTone(node.status);
        return (
          <g key={node.index}>
            <Node x={nodeX} y={Y} w={SERVER.w} h={SERVER.h} radius={3} role="service" tone={tone} />
            <Label
              x={nodeX}
              y={Y + SERVER.h / 2 + 8}
              size={8}
              mono
              tone={node.status === "failed" ? "fail" : node.status === "new" ? "on" : "idle"}
            >
              {versionOf(node.status)}
            </Label>
          </g>
        );
      })}

      <Label x={CHART.x} y={CHART.top - 14} anchor="start" size={10}>
        {copy.chart}
      </Label>
      <Label
        x={CHART.x + CHART.w}
        y={CHART.top - 14}
        anchor="end"
        size={10}
        mono
        tone={state.failed > 0 ? "fail" : "idle"}
      >
        {copy.failed(state.failed, total)}
      </Label>
      <path d={`M${CHART.x} ${CHART.bottom}H${CHART.x + CHART.w}`} stroke={WIRE} strokeWidth={1} />
      <Label x={CHART.x - 4} y={CHART.top} anchor="end" size={9} mono>
        {total}
      </Label>
      {series.length > 1 ? (
        <path
          d={line}
          fill="none"
          stroke={toneColor("fail")}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      ) : null}
      {Array.from({ length: Math.floor(scene.runMs / 1000) + 1 }, (_, second) => (
        <Label key={second} x={x(second * 1000)} y={CHART.bottom + 11} size={9} mono>
          {`${second}s`}
        </Label>
      ))}

      {ended ? (
        <Label
          x={WIDTH - 10}
          y={HEIGHT - 12}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome.tone}
        >
          {outcome.text}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={HEIGHT - 12} anchor="end" size={11} tone="on">
          {phaseText(copy, state.phase, params.waves.length)}
        </Label>
      )}
    </Diagram>
  );
}
