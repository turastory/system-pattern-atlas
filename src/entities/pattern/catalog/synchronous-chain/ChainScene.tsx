import { ChainDiagram } from "@/entities/pattern/catalog/synchronous-chain/ChainDiagram";
import { COPY } from "@/entities/pattern/catalog/synchronous-chain/copy";
import { RECORDED } from "@/entities/pattern/catalog/synchronous-chain/recordedRuns";
import {
  SCENE_TIMING,
  type SceneId,
  sceneRequest,
  successRate,
} from "@/entities/pattern/catalog/synchronous-chain/simulation";
import { percent, timeline, twoDecimals } from "@/entities/pattern/catalog/synchronous-chain/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Meter } from "@/shared/sim/diagram";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const BAR_X = 118;
const BAR_W = 116;
const PANEL_Y = 150;
const ROW_H = 20;

type Copy = (typeof COPY)["ko" | "en"];

interface Row {
  readonly label: string;
  readonly text: string;
  /** Bars as shares of the axis; a second bar draws under the first. */
  readonly bars?: readonly { value: number; tone: Tone; tick?: number }[];
  readonly tone?: Tone;
}

const rateBar = (share: number) => (share - 0.99) / 0.01;
const msBar = (ms: number) => ms / 150;

/** The recorded numbers each scene shows under its request. */
function panel(scene: SceneId, copy: Copy): { axis?: string; rows: readonly Row[] } {
  const runs = RECORDED.runs;
  const ms = (value: number) => copy.ms(twoDecimals(value));
  switch (scene) {
    case "one":
      return {
        rows: [
          { label: copy.success, text: percent(successRate("chain", 1)) },
          { label: "p50", text: ms(runs.chain[1].p50Ms) },
          { label: "p99", text: ms(runs.chain[1].p99Ms) },
        ],
      };
    case "chain":
      return {
        axis: copy.rateAxis,
        rows: RECORDED.ks.map((k) => ({
          label: copy.services(k),
          text: percent(successRate("chain", k)),
          bars: [
            {
              value: rateBar(successRate("chain", k)),
              tone: k === 8 ? "fail" : "on",
              tick: rateBar(RECORDED.expected[k]),
            },
          ],
          tone: k === 8 ? "fail" : "on",
        })),
      };
    case "tail":
      return {
        axis: copy.latencyAxis,
        rows: RECORDED.ks.map((k) => ({
          label: copy.services(k),
          text: copy.p50p99(twoDecimals(runs.chain[k].p50Ms), twoDecimals(runs.chain[k].p99Ms)),
          bars: [
            { value: msBar(runs.chain[k].p50Ms), tone: "on" },
            { value: msBar(runs.chain[k].p99Ms), tone: "block" },
          ],
        })),
      };
    case "fanout":
      return {
        axis: copy.msAxis,
        rows: [
          {
            label: copy.chainP50,
            text: ms(runs.chain[8].p50Ms),
            bars: [{ value: msBar(runs.chain[8].p50Ms), tone: "on" }],
          },
          {
            label: copy.fanP50,
            text: ms(runs.fanout[8].p50Ms),
            bars: [{ value: msBar(runs.fanout[8].p50Ms), tone: "on" }],
          },
          {
            label: copy.chainP99,
            text: ms(runs.chain[8].p99Ms),
            bars: [{ value: msBar(runs.chain[8].p99Ms), tone: "block" }],
          },
          {
            label: copy.fanP99,
            text: ms(runs.fanout[8].p99Ms),
            bars: [{ value: msBar(runs.fanout[8].p99Ms), tone: "block" }],
          },
          { label: copy.fanRate, text: percent(successRate("fanout", 8)), tone: "fail" },
        ],
      };
    case "async":
      return {
        axis: copy.msAxis,
        rows: [
          { label: copy.chainRate, text: percent(successRate("chain", 8)), tone: "fail" },
          { label: copy.asyncRate, text: percent(successRate("async", 8)) },
          {
            label: copy.chainP99,
            text: ms(runs.chain[8].p99Ms),
            bars: [{ value: msBar(runs.chain[8].p99Ms), tone: "block" }],
          },
          {
            label: copy.asyncP99,
            text: ms(runs.async[8].p99Ms),
            bars: [{ value: msBar(runs.async[8].p99Ms), tone: "on" }],
          },
          {
            label: copy.lagP99,
            text: ms(runs.async[8].lagP99Ms),
            bars: [{ value: msBar(runs.async[8].lagP99Ms), tone: "probe" }],
          },
          { label: copy.retried, text: copy.count(runs.async[8].retried.toLocaleString("en-US")) },
        ],
      };
  }
}

/** One chapter's scene: one request through the services, then the recorded numbers. */
export function ChainScene({ scene }: { scene: SceneId }) {
  const copy = COPY[useLocale()];
  const period = SCENE_TIMING.playMs + SCENE_TIMING.holdMs;
  const elapsed = useLoopTime(period, SCENE_TIMING.playMs + 50);
  const p = Math.min(1, elapsed / SCENE_TIMING.playMs);
  const req = sceneRequest(scene);
  const t = timeline(req);
  const isAnswered = p >= t.answerAt;
  const isDone = p >= 1;
  const { axis, rows } = panel(scene, copy);
  const top = axis ? PANEL_Y + 14 : PANEL_Y;
  const height = top + rows.length * ROW_H + 6;
  const diagramY = req.shape === "chain" ? 66 : 82;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      <ChainDiagram
        req={req}
        t={t}
        p={p}
        x0={X0 + 12}
        x1={req.shape === "fanout" ? X1 - 70 : X1 - 14}
        y={diagramY}
        spread={req.shape === "fanout" ? 51 : 40}
        w={req.shape === "fanout" ? 34 : 28}
        h={req.shape === "fanout" ? 13 : 22}
        fontSize={req.shape === "fanout" ? 8 : 10}
        labels={{ client: copy.client, broker: copy.broker }}
      />
      {isAnswered ? (
        <Label
          x={X0}
          y={req.shape === "chain" ? 106 : req.shape === "async" ? 30 : 140}
          anchor="start"
          size={9.5}
          mono
          weight={700}
          tone={req.ok ? (req.ms > 100 ? "block" : "on") : "fail"}
        >
          {req.ok ? copy.answered(twoDecimals(req.ms)) : copy.failed}
        </Label>
      ) : null}
      {req.shape === "async" && isDone ? (
        <Label x={X1} y={140} anchor="end" size={9.5} mono weight={700} tone="probe">
          {copy.done(twoDecimals(req.lagMs))}
        </Label>
      ) : null}
      {axis ? (
        <Label x={X0} y={PANEL_Y + 2} anchor="start" size={8.5}>
          {axis}
        </Label>
      ) : null}
      {rows.map((row, i) => {
        const y = top + i * ROW_H + 10;
        const reveal = isDone || p >= 0.6 + (0.4 * i) / rows.length;
        return (
          <g key={row.label}>
            <Label x={X0} y={y + 3} anchor="start" size={9} mono>
              {row.label}
            </Label>
            {reveal
              ? row.bars?.map((bar, b) => (
                  <Meter
                    key={b}
                    x={BAR_X}
                    y={y - 4 + b * 6}
                    w={BAR_W}
                    h={4}
                    value={bar.value}
                    threshold={bar.tick}
                    tone={bar.tone}
                  />
                ))
              : null}
            {reveal ? (
              <Label
                x={X1}
                y={y + 3}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={row.tone ?? "on"}
              >
                {row.text}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}
