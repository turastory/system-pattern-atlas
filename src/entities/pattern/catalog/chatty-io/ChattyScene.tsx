import { COPY } from "@/entities/pattern/catalog/chatty-io/copy";
import { RECORDED, summaryRatios } from "@/entities/pattern/catalog/chatty-io/recordedRuns";
import {
  BATCH_SIZES,
  LOOP_SIZES,
  MAX_IN_FLIGHT,
  ONE_BY_ONE,
  PAGE,
  PROPERTIES,
  run,
  SCENE_TIMING,
  type SceneId,
} from "@/entities/pattern/catalog/chatty-io/simulation";
import {
  BATCH_COLOR,
  CHATTY_COLOR,
  EMPTY_COLOR,
  shortMs,
} from "@/entities/pattern/catalog/chatty-io/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const BAR_X = 8;
const BAR_W = 336;

type Copy = (typeof COPY)["ko" | "en"];

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** A labelled row: name at the left, value at the right, a bar below growing to `share`. */
function BarRow({
  y,
  label,
  value,
  share,
  color,
  tone,
  isShown,
}: {
  y: number;
  label: string;
  value: string;
  share: number;
  color: string;
  tone: "on" | "block";
  isShown: boolean;
}) {
  return (
    <g>
      <Label x={X0} y={y} anchor="start" size={9.5} mono tone="on">
        {label}
      </Label>
      <rect
        x={BAR_X}
        y={y + 8}
        width={BAR_W}
        height={9}
        fill="none"
        stroke={EMPTY_COLOR}
        strokeWidth={0.6}
      />
      <rect x={BAR_X} y={y + 8} width={Math.max(1.5, BAR_W * share)} height={9} fill={color} />
      {isShown ? (
        <Label x={X1} y={y} anchor="end" size={9} mono weight={700} tone={tone}>
          {value}
        </Label>
      ) : null}
    </g>
  );
}

/** Recorded rows under a model scene: the local HTTP run of the same strategy. */
function RecordedRows({
  copy,
  y,
  runs,
  tone,
}: {
  copy: Copy;
  y: number;
  runs: readonly { key: "noDelay" | "delay1ms"; medianMs: number; requests: number }[];
  tone: "on" | "block";
}) {
  return (
    <g>
      <Label x={X0} y={y} anchor="start" size={9.5} mono weight={700} tone="probe">
        {copy.recorded}
      </Label>
      {runs.map((row, index) => (
        <g key={row.key}>
          <Label x={X0} y={y + 16 + index * 15} anchor="start" size={9} mono>
            {copy.recordedRow[row.key]}
          </Label>
          <Label x={X1} y={y + 16 + index * 15} anchor="end" size={9} mono weight={700} tone={tone}>
            {`${copy.requests(row.requests)}, ${copy.ms(shortMs(row.medianMs))}`}
          </Label>
        </g>
      ))}
    </g>
  );
}

/** Chapter 1: three properties, one call each, against one call for the whole user. */
function PropertiesScene({ copy, progress }: { copy: Copy; progress: number }) {
  const lanes = [
    {
      key: "oneByOne",
      timeline: run(PROPERTIES, ONE_BY_ONE),
      names: copy.property,
      color: CHATTY_COLOR,
      tone: "block" as const,
    },
    {
      key: "together",
      timeline: run(PROPERTIES, { kind: "batched", maxBatch: PROPERTIES }),
      names: [copy.all],
      color: BATCH_COLOR,
      tone: "on" as const,
    },
  ] as const;
  const axisMs = 7;
  const nowMs = clamp(progress / 0.85) * axisMs;
  const x = (ms: number) => BAR_X + (Math.min(ms, nowMs) / axisMs) * BAR_W;
  return (
    <Diagram width={WIDTH} height={136} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.properties}
      </Label>
      {lanes.map((lane, index) => {
        const y = 36 + index * 52;
        const isDone = nowMs >= lane.timeline.elapsedMs;
        const started = lane.timeline.calls.filter((call) => nowMs > call.startMs).length;
        return (
          <g key={lane.key}>
            <Label x={X0} y={y} anchor="start" size={9.5} mono weight={700} tone="on">
              {copy.lanes[lane.key]}
            </Label>
            <Label
              x={X1}
              y={y}
              anchor="end"
              size={9}
              mono
              weight={700}
              tone={isDone ? lane.tone : "idle"}
            >
              {isDone
                ? `${copy.requests(lane.timeline.requests)}, ${copy.ms(String(lane.timeline.elapsedMs))}`
                : copy.requests(started)}
            </Label>
            <line
              x1={BAR_X}
              x2={BAR_X + BAR_W}
              y1={y + 14}
              y2={y + 14}
              stroke={EMPTY_COLOR}
              strokeWidth={0.6}
            />
            {lane.timeline.calls.map((call, i) =>
              nowMs > call.startMs ? (
                <g key={i}>
                  <rect
                    x={x(call.startMs) + 0.5}
                    y={y + 7}
                    width={Math.max(0.5, x(call.endMs) - x(call.startMs) - 1)}
                    height={14}
                    fill={lane.color}
                    opacity={nowMs >= call.endMs ? 1 : 0.45}
                  />
                  {nowMs >= call.endMs ? (
                    <Label x={(x(call.startMs) + x(call.endMs)) / 2} y={y + 34} size={8.5} mono>
                      {lane.names[i] ?? ""}
                    </Label>
                  ) : null}
                </g>
              ) : null,
            )}
          </g>
        );
      })}
    </Diagram>
  );
}

/** Chapter 2: the per-item loop at 10, 100 and 1,000 items, then the recorded HTTP runs. */
function LoopScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows = LOOP_SIZES.map((n) => ({ n, timeline: run(n, ONE_BY_ONE) }));
  const maxMs = rows.at(-1)!.timeline.elapsedMs;
  const play = clamp(progress / 0.85);
  const { noDelay, delay1ms } = RECORDED.http;
  return (
    <Diagram width={WIDTH} height={30 + rows.length * 32 + 52} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.loop}
      </Label>
      {rows.map(({ n, timeline }, index) => {
        const nowMs = play * maxMs;
        const share = Math.min(nowMs, timeline.elapsedMs) / maxMs;
        return (
          <BarRow
            key={n}
            y={34 + index * 32}
            label={copy.items(n)}
            value={`${copy.requests(timeline.requests)}, ${copy.ms(String(timeline.elapsedMs))}`}
            share={share}
            color={CHATTY_COLOR}
            tone="block"
            isShown={nowMs >= timeline.elapsedMs}
          />
        );
      })}
      {progress >= 0.85 ? (
        <RecordedRows
          copy={copy}
          y={34 + rows.length * 32 + 4}
          tone="block"
          runs={[
            { key: "noDelay", ...noDelay.oneByOne },
            { key: "delay1ms", ...delay1ms.oneByOne },
          ]}
        />
      ) : null}
    </Diagram>
  );
}

const SLOT_H = 7;

/** Chapter 3: 100 calls in 10 slots; the waits overlap, the request count stays. */
function ConcurrentScene({ copy, progress }: { copy: Copy; progress: number }) {
  const timeline = run(PAGE, { kind: "concurrent", maxInFlight: MAX_IN_FLIGHT });
  const axisMs = timeline.elapsedMs;
  const nowMs = clamp(progress / 0.85) * axisMs;
  const x = (ms: number) => X0 + (Math.min(ms, nowMs) / axisMs) * 240;
  const slots = Array.from(
    { length: MAX_IN_FLIGHT },
    () => [] as (typeof timeline.calls)[number][],
  );
  for (const call of timeline.calls) {
    const slot = slots.find((list) => (list.at(-1)?.endMs ?? 0) <= call.startMs)!;
    slot.push(call);
  }
  const started = timeline.calls.filter((call) => nowMs > call.startMs).length;
  const top = 26;
  const bottom = top + MAX_IN_FLIGHT * (SLOT_H + 2);
  const { noDelay, delay1ms } = RECORDED.http;
  return (
    <Diagram width={WIDTH} height={bottom + 70} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.concurrent}
      </Label>
      {slots.map((calls, s) => (
        <g key={s}>
          {calls.map((call, i) =>
            nowMs > call.startMs ? (
              <rect
                key={i}
                x={x(call.startMs) + 0.4}
                y={top + s * (SLOT_H + 2)}
                width={Math.max(0.4, x(call.endMs) - x(call.startMs) - 0.8)}
                height={SLOT_H}
                fill={CHATTY_COLOR}
                opacity={nowMs >= call.endMs ? 1 : 0.45}
              />
            ) : null,
          )}
        </g>
      ))}
      <Label x={X1} y={top + 6} anchor="end" size={9} mono weight={700} tone="block">
        {copy.requests(started)}
      </Label>
      {nowMs >= axisMs ? (
        <>
          <Label x={X1} y={top + 21} anchor="end" size={9} mono weight={700} tone="block">
            {copy.peak(timeline.peakInFlight)}
          </Label>
          <Label x={X1} y={top + 36} anchor="end" size={9} mono weight={700} tone="on">
            {copy.ms(String(timeline.elapsedMs))}
          </Label>
        </>
      ) : null}
      {progress >= 0.85 ? (
        <RecordedRows
          copy={copy}
          y={bottom + 18}
          tone="block"
          runs={[
            { key: "noDelay", ...noDelay.concurrent10 },
            { key: "delay1ms", ...delay1ms.concurrent10 },
          ]}
        />
      ) : null}
    </Diagram>
  );
}

/** Chapter 4: one by one against batches of 25 and 100, then the recorded batched runs. */
function BatchedScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows = [
    { label: copy.lanes.oneByOne, timeline: run(PAGE, ONE_BY_ONE), isBatch: false },
    ...BATCH_SIZES.map((maxBatch) => ({
      label: copy.batch(maxBatch),
      timeline: run(PAGE, { kind: "batched", maxBatch }),
      isBatch: true,
    })),
  ];
  const maxMs = rows[0]!.timeline.elapsedMs;
  const nowMs = clamp(progress / 0.85) * maxMs;
  const { noDelay, delay1ms } = RECORDED.http;
  return (
    <Diagram width={WIDTH} height={30 + rows.length * 32 + 52} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.batched}
      </Label>
      {rows.map((row, index) => (
        <BarRow
          key={row.label}
          y={34 + index * 32}
          label={row.label}
          value={`${copy.requests(row.timeline.requests)}, ${copy.ms(String(row.timeline.elapsedMs))}`}
          share={Math.min(nowMs, row.timeline.elapsedMs) / maxMs}
          color={row.isBatch ? BATCH_COLOR : CHATTY_COLOR}
          tone={row.isBatch ? "on" : "block"}
          isShown={nowMs >= row.timeline.elapsedMs}
        />
      ))}
      {progress >= 0.85 ? (
        <RecordedRows
          copy={copy}
          y={34 + rows.length * 32 + 4}
          tone="on"
          runs={[
            { key: "noDelay", ...noDelay.batched },
            { key: "delay1ms", ...delay1ms.batched },
          ]}
        />
      ) : null}
    </Diagram>
  );
}

/** Chapter 5: how much batching saved where a round trip exists and where it does not. */
function SummaryScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows = summaryRatios();
  const max = Math.max(...rows.map((row) => row.ratio));
  return (
    <Diagram width={WIDTH} height={30 + rows.length * 32} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.summary}
      </Label>
      {rows.map((row, index) => {
        const t = clamp((progress * 1.25 - index / rows.length) * rows.length);
        const isHttp = row.key === "noDelay" || row.key === "delay1ms";
        return (
          <BarRow
            key={row.key}
            y={34 + index * 32}
            label={copy.summaryRow[row.key]}
            value={copy.times(row.ratio.toFixed(2))}
            share={(row.ratio / max) * t}
            color={isHttp ? CHATTY_COLOR : BATCH_COLOR}
            tone={isHttp ? "block" : "on"}
            isShown={t >= 1}
          />
        );
      })}
    </Diagram>
  );
}

/** One chapter's scene, looping. */
export function ChattyScene({ scene }: { scene: SceneId }) {
  const copy = COPY[useLocale()];
  const period = SCENE_TIMING.playMs + SCENE_TIMING.holdMs;
  const elapsed = useLoopTime(period, SCENE_TIMING.playMs + 50);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  switch (scene) {
    case "properties":
      return <PropertiesScene copy={copy} progress={progress} />;
    case "loop":
      return <LoopScene copy={copy} progress={progress} />;
    case "concurrent":
      return <ConcurrentScene copy={copy} progress={progress} />;
    case "batched":
      return <BatchedScene copy={copy} progress={progress} />;
    case "summary":
      return <SummaryScene copy={copy} progress={progress} />;
  }
}
