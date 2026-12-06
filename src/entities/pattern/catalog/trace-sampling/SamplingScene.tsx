import { COPY } from "@/entities/pattern/catalog/trace-sampling/copy";
import {
  adaptiveProbabilities,
  ALWAYS_CHILD,
  ENDPOINTS,
  fixedRate,
  HEAD,
  isPartial,
  KEEP_ALL,
  PARENT_CHILD,
  recorded,
  ROOT_SAMPLER,
  SERVICES,
  STREAM,
  STREAM_SEED,
  summarize,
  TAIL,
  traffic,
  type Strategy,
} from "@/entities/pattern/catalog/trace-sampling/simulation";
import {
  dotAt,
  kindTone,
  logShare,
  settledAtMs,
  type Lane,
} from "@/entities/pattern/catalog/trace-sampling/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Node } from "@/shared/sim/diagram";
import { GRID, INK, STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 230;
const HOLD_MS = 1800;

export type StreamSceneId = "keepall" | "head" | "tail";
export type SamplingSceneId = StreamSceneId | "partial" | "adaptive";

/** Model runs: a stream of traces through a strategy, partial traces, adaptive rates. */
export function SamplingScene({ scene }: { readonly scene: SamplingSceneId }) {
  if (scene === "partial") return <PartialScene />;
  if (scene === "adaptive") return <AdaptiveScene />;
  return <StreamScene scene={scene} />;
}

export const ITEMS = traffic(STREAM, STREAM_SEED);
export const STRATEGIES: Record<StreamSceneId, Strategy> = {
  keepall: KEEP_ALL,
  head: HEAD,
  tail: TAIL,
};
export const LANE: Lane = {
  from: 62,
  gate: 132,
  bufferFrom: 124,
  bufferTo: 226,
  to: 282,
  speed: 0.2,
};
const LANE_Y = 104;

function StreamScene({ scene }: { readonly scene: StreamSceneId }) {
  const copy = COPY[useLocale()];
  const strategy = STRATEGIES[scene];
  const play = settledAtMs(ITEMS, strategy, LANE);
  const time = useLoopTime(play + HOLD_MS, play);
  const dots = ITEMS.map((item) => ({ item, dot: dotAt(item, strategy, LANE, time) }));
  const stored = dots.filter(({ dot }) => dot?.isStored).map(({ item }) => item);
  const total = summarize(ITEMS, strategy);
  const isDone = time >= play;
  const count = (kind: "error" | "slow") => stored.filter((item) => item.kind === kind).length;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.stream[strategy.kind]}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.stream[strategy.kind]}
      </Label>
      <Node x={32} y={LANE_Y} w={48} h={56} role="service" glyph="service" glyphScale={0.9} />
      <Label x={32} y={LANE_Y + 40} size={9}>
        {copy.services}
      </Label>
      <path d={`M${LANE.from} ${LANE_Y}H${LANE.to}`} stroke={WIRE} strokeWidth={1.2} />
      {strategy.kind === "head" ? (
        <>
          <rect
            x={LANE.gate - 3}
            y={LANE_Y - 22}
            width={6}
            height={44}
            rx={2}
            fill={STATE.probe.soft}
            stroke={STATE.probe.strong}
          />
          <Label x={LANE.gate} y={LANE_Y - 32} size={9.5} mono weight={700} tone="probe">
            {copy.gate}
          </Label>
        </>
      ) : null}
      {strategy.kind === "tail" ? (
        <>
          <rect
            x={LANE.bufferFrom}
            y={LANE_Y - 18}
            width={LANE.bufferTo - LANE.bufferFrom}
            height={36}
            rx={6}
            fill={STATE.probe.soft}
            stroke={STATE.probe.strong}
          />
          <Label
            x={(LANE.bufferFrom + LANE.bufferTo) / 2}
            y={LANE_Y - 28}
            size={9.5}
            mono
            weight={700}
            tone="probe"
          >
            {copy.buffer}
          </Label>
        </>
      ) : null}
      <Node x={312} y={LANE_Y} w={48} h={56} role="store" glyph="database" glyphScale={0.9} />
      <Label x={312} y={LANE_Y + 40} size={9}>
        {copy.storage}
      </Label>
      {dots.map(({ item, dot }) =>
        dot && !dot.isStored && dot.opacity > 0 ? (
          <circle
            key={item.id}
            cx={dot.x}
            cy={LANE_Y}
            r={3.4}
            fill={toneColor(kindTone(item.kind))}
            opacity={dot.opacity}
          />
        ) : null,
      )}
      <Label x={312} y={LANE_Y - 42} size={10} mono weight={700} tone="on">
        {copy.stored(stored.length, ITEMS.length)}
      </Label>
      <circle cx={70} cy={176} r={3.4} fill={toneColor("fail")} />
      <Label x={78} y={176} anchor="start" size={9}>
        {copy.legend.error}
      </Label>
      <circle cx={120} cy={176} r={3.4} fill={toneColor("block")} />
      <Label x={128} y={176} anchor="start" size={9}>
        {copy.legend.slow}
      </Label>
      <Label x={WIDTH - 8} y={176} anchor="end" size={9.5} mono tone="on">
        {copy.spans(stored.reduce((sum, item) => sum + item.spans, 0))}
      </Label>
      {isDone ? (
        <Label
          x={WIDTH - 8}
          y={HEIGHT - 9}
          anchor="end"
          size={11}
          weight={700}
          tone={total.keptErrors < total.errors ? "fail" : "on"}
        >
          {copy.found(count("error"), total.errors, count("slow"), total.slow)}
        </Label>
      ) : null}
    </Diagram>
  );
}

export const PARTIAL_ROWS = ITEMS.slice(0, 8);
const CELL = { w: 44, h: 11, gap: 4 } as const;

function PartialPanel({
  x,
  title,
  child,
  shown,
}: {
  readonly x: number;
  readonly title: string;
  readonly child: typeof PARENT_CHILD;
  readonly shown: number;
}) {
  return (
    <g>
      <Label x={x} y={32} anchor="start" size={9.5} weight={700} tone="on">
        {title}
      </Label>
      {SERVICES.map((service, index) => (
        <Label
          key={service}
          x={x + index * (CELL.w + CELL.gap) + CELL.w / 2}
          y={48}
          size={8.5}
          mono
        >
          {service}
        </Label>
      ))}
      {PARTIAL_ROWS.slice(0, shown).map((item, row) => {
        const services = recorded(item, ROOT_SAMPLER, child);
        const y = 62 + row * 17;
        const partial = isPartial(services);
        return (
          <g key={item.id}>
            {partial ? (
              <rect
                x={x - 3}
                y={y - CELL.h / 2 - 3}
                width={3 * CELL.w + 2 * CELL.gap + 6}
                height={CELL.h + 6}
                rx={3}
                fill="none"
                stroke={STATE.block.strong}
                strokeWidth={1.2}
              />
            ) : null}
            {services.map((isRecorded, index) => (
              <rect
                key={index}
                x={x + index * (CELL.w + CELL.gap)}
                y={y - CELL.h / 2}
                width={CELL.w}
                height={CELL.h}
                rx={2}
                fill={isRecorded ? INK : "none"}
                stroke={isRecorded ? INK : GRID}
                strokeDasharray={isRecorded ? undefined : "3 2"}
              />
            ))}
          </g>
        );
      })}
    </g>
  );
}

const ROW_MS = 450;

function PartialScene() {
  const copy = COPY[useLocale()].partial;
  const play = ROW_MS * PARTIAL_ROWS.length;
  const time = useLoopTime(play + HOLD_MS, play);
  const shown = Math.min(PARTIAL_ROWS.length, Math.floor(time / ROW_MS) + 1);
  const partials = (child: typeof PARENT_CHILD) =>
    PARTIAL_ROWS.filter((item) => isPartial(recorded(item, ROOT_SAMPLER, child))).length;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.title}
      </Label>
      <PartialPanel x={14} title={copy.parent} child={PARENT_CHILD} shown={shown} />
      <PartialPanel x={190} title={copy.always} child={ALWAYS_CHILD} shown={shown} />
      {time >= play ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11} weight={700} tone="block">
          {copy.outcome(partials(PARENT_CHILD), partials(ALWAYS_CHILD), PARTIAL_ROWS.length)}
        </Label>
      ) : null}
    </Diagram>
  );
}

const TARGET = 1;
const FIXED = 0.001;
const AXIS = { x: 130, w: 150, min: 0.005, max: 2 } as const;

function AdaptiveScene() {
  const copy = COPY[useLocale()].adaptive;
  const play = 2400;
  const time = useLoopTime(play + HOLD_MS, play);
  const fixed = fixedRate(ENDPOINTS, FIXED);
  const adaptive = adaptiveProbabilities(ENDPOINTS, TARGET).map(
    (probability, index) => probability * ENDPOINTS[index]!.rate,
  );
  const grow = (from: number) => Math.min(1, Math.max(0, (time - from) / 600));
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.title}
      </Label>
      <rect x={AXIS.x} y={30} width={10} height={8} rx={1.5} fill={INK} opacity={0.35} />
      <Label x={AXIS.x + 14} y={34} anchor="start" size={9}>
        {copy.fixed}
      </Label>
      <rect x={AXIS.x} y={44} width={10} height={8} rx={1.5} fill={STATE.probe.strong} />
      <Label x={AXIS.x + 14} y={48} anchor="start" size={9}>
        {copy.adaptive}
      </Label>
      {ENDPOINTS.map((endpoint, index) => {
        const y = 86 + index * 56;
        const rows = [
          { value: fixed[index]!, fill: INK, opacity: 0.35, from: 0 },
          { value: adaptive[index]!, fill: STATE.probe.strong, opacity: 1, from: 1200 },
        ];
        return (
          <g key={endpoint.name}>
            <Label x={8} y={y} anchor="start" size={9.5} weight={700} mono tone="on">
              {endpoint.name}
            </Label>
            <Label x={8} y={y + 14} anchor="start" size={8.5} mono>
              {`${endpoint.rate} req/s`}
            </Label>
            {rows.map((row, r) => {
              const by = y - 8 + r * 16;
              const shown = grow(row.from + index * 300);
              return (
                <g key={r}>
                  <rect x={AXIS.x} y={by - 5} width={AXIS.w} height={10} rx={2} fill={GRID} />
                  <rect
                    x={AXIS.x}
                    y={by - 5}
                    width={AXIS.w * logShare(row.value, AXIS.min, AXIS.max) * shown}
                    height={10}
                    rx={2}
                    fill={row.fill}
                    opacity={row.opacity}
                  />
                  {shown >= 1 ? (
                    <Label x={WIDTH - 8} y={by} anchor="end" size={9.5} mono tone="on">
                      {copy.perSecond(Math.round(row.value * 100) / 100)}
                    </Label>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
      {time >= play ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11} weight={700} tone="probe">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
