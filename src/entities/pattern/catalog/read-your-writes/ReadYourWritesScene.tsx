import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/read-your-writes/copy";
import { RECORDED } from "@/entities/pattern/catalog/read-your-writes/recordedRuns";
import {
  outcomeOf,
  runOf,
  SLOW,
  stateAt,
  type SceneCase,
} from "@/entities/pattern/catalog/read-your-writes/simulation";
import {
  checkSpan,
  readsStarted,
  readTone,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/read-your-writes/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { FAINT, GRID, INK, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
const USER: Point = [52, 64];
const PRIMARY: Point = [190, 34];
const REPLICA: Point = [190, 98];
const NW = 92;
const NH = 28;
const ROW_Y = { primary: 156, r2: 184 } as const;
const STRIP: Strip = { x: 74, w: 266, spanMs: 2_200 };

const TO_PRIMARY: readonly Point[] = [
  [USER[0] + 35, USER[1] - 8],
  [PRIMARY[0] - NW / 2, PRIMARY[1]],
];
const TO_REPLICA: readonly Point[] = [
  [USER[0] + 35, USER[1] + 8],
  [REPLICA[0] - NW / 2, REPLICA[1]],
];
const WAL: readonly Point[] = [
  [PRIMARY[0], PRIMARY[1] + NH / 2],
  [REPLICA[0], REPLICA[1] - NH / 2],
];

/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_600;

/**
 * One recorded case, looping: the user, the PostgreSQL primary and replica r2 (1.5 s replay
 * delay) on top, and the time strip of the user's write and reads underneath.
 */
export function ReadYourWritesScene({ scene }: { readonly scene: SceneCase }) {
  const copy = COPY[useLocale()];
  const run = useMemo(() => runOf(RECORDED, scene), [scene]);
  const length = run.endsAt * SLOW;
  const time = useLoopTime(length + HOLD_MS, length);
  const ms = Math.min(time, length) / SLOW;
  const ended = time >= length;
  const state = stateAt(run, ms);
  const reading = state.reading;
  const readLane = (node: "primary" | "r2") =>
    reading?.node === node ? readTone(reading) : state.checking && node === "r2" ? "probe" : "idle";
  const toPrimaryTone = state.step === "write" ? "on" : readLane("primary");
  const walTone = ms >= run.ackAt && ms < run.applyAt.r2 ? "block" : "idle";
  const check = checkSpan(run, ms);
  const caption =
    state.step === "read" ? (reading ? copy.steps.read(reading.node) : "") : copy.steps[state.step];
  const showReplica = scene !== "primary";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Lane points={TO_PRIMARY} tone={toPrimaryTone} weight={1.4} />
      {showReplica ? <Lane points={TO_REPLICA} tone={readLane("r2")} weight={1.4} /> : null}
      <Lane points={WAL} tone={walTone} weight={1.2} dashed />
      <Node
        x={USER[0]}
        y={USER[1]}
        w={70}
        h={40}
        radius={8}
        role="client"
        glyph="client"
        glyphScale={0.7}
        label={copy.user}
        fontSize={11}
      />
      <Node
        x={PRIMARY[0]}
        y={PRIMARY[1]}
        w={NW}
        h={NH}
        radius={6}
        role="store"
        label={`primary ${state.values.primary}`}
        fontSize={11}
      />
      <Node
        x={REPLICA[0]}
        y={REPLICA[1]}
        w={NW}
        h={NH}
        radius={6}
        role="store"
        label={`r2 ${state.values.r2}`}
        fontSize={11}
        {...(state.checking ? { tone: "probe" as const } : {})}
      />
      <Label x={REPLICA[0]} y={REPLICA[1] + 23} size={9}>
        {copy.lag}
      </Label>
      {state.lastRead ? (
        <Label x={296} y={64} size={13} weight={700} tone={readTone(state.lastRead)} mono>
          {copy.read(state.lastRead.value)}
        </Label>
      ) : null}
      {run.token && ms >= run.ackAt ? (
        <Label x={296} y={86} size={9} mono>
          {`LSN ${run.token}`}
        </Label>
      ) : null}

      {run.windowMs !== null ? (
        <g>
          <rect
            x={stripX(STRIP, 0)}
            y={ROW_Y.primary - 9}
            width={stripX(STRIP, run.windowMs) - stripX(STRIP, 0)}
            height={18}
            fill={GRID}
            opacity={0.7}
          />
          <Label x={STRIP.x} y={ROW_Y.primary - 22} anchor="start" size={9}>
            {copy.window}
          </Label>
        </g>
      ) : null}
      {(["primary", "r2"] as const).map((row) => (
        <g key={row}>
          <Label x={STRIP.x - 8} y={ROW_Y[row]} anchor="end" size={10} mono>
            {row}
          </Label>
          <line
            x1={STRIP.x}
            x2={STRIP.x + STRIP.w}
            y1={ROW_Y[row]}
            y2={ROW_Y[row]}
            stroke={GRID}
            strokeWidth={1}
          />
        </g>
      ))}
      {ms >= run.ackAt ? (
        <rect
          x={stripX(STRIP, run.ackAt) - 3.5}
          y={ROW_Y.primary - 3.5}
          width={7}
          height={7}
          fill={INK}
        />
      ) : null}
      {ms >= run.applyAt.r2 ? (
        <line
          x1={stripX(STRIP, run.applyAt.r2)}
          x2={stripX(STRIP, run.applyAt.r2)}
          y1={ROW_Y.r2 - 9}
          y2={ROW_Y.r2 + 9}
          stroke={INK}
          strokeWidth={1.4}
        />
      ) : null}
      {check ? (
        <rect
          x={stripX(STRIP, check.from)}
          y={ROW_Y.r2 - 4}
          width={Math.max(1, stripX(STRIP, check.to) - stripX(STRIP, check.from))}
          height={8}
          rx={2}
          fill={toneColor("probe")}
          opacity={0.6}
        />
      ) : null}
      {readsStarted(run, ms).map((read) => (
        <circle
          key={read.step}
          cx={stripX(STRIP, read.at)}
          cy={ROW_Y[read.node === "primary" ? "primary" : "r2"]}
          r={4}
          fill={toneColor(readTone(read))}
        />
      ))}
      <line
        x1={stripX(STRIP, ms)}
        x2={stripX(STRIP, ms)}
        y1={ROW_Y.primary - 12}
        y2={ROW_Y.r2 + 12}
        stroke={FAINT}
        strokeWidth={0.8}
      />
      {[0, 1_000, 2_000].map((tick) => (
        <Label key={tick} x={stripX(STRIP, tick)} y={206} size={8} mono>
          {`${tick / 1000}s`}
        </Label>
      ))}

      <Label x={10} y={230} anchor="start" size={11} weight={600} tone="on">
        {caption}
      </Label>
      <Label
        x={342}
        y={230}
        anchor="end"
        size={ended ? 12 : 11}
        weight={ended ? 700 : 600}
        tone={state.staleReads > 0 ? "fail" : "on"}
      >
        {ended ? copy.outcome[outcomeOf(run)] : copy.stale(state.staleReads, state.reads)}
      </Label>
    </Diagram>
  );
}
