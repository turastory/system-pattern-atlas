import { COPY } from "@/entities/pattern/catalog/shuffle-sharding/copy";
import { CUSTOMERS, replay } from "@/entities/pattern/catalog/shuffle-sharding/simulation";
import {
  cellOf,
  handTones,
  STATE_TONE,
  STATES,
} from "@/entities/pattern/catalog/shuffle-sharding/stage";
import type { ShuffleScene } from "@/entities/pattern/catalog/shuffle-sharding/story";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { GRID, PAPER, STATE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 214;
const WORKER = { y: 44, w: 32, h: 22, x0: 50, step: 36 } as const;
const COLUMNS = 7;
const CELL = { w: 40, h: 20, gapX: 6, gapY: 7, y0: 78 } as const;
const GRID_X0 = (WIDTH - (COLUMNS * (CELL.w + CELL.gapX) - CELL.gapX)) / 2;
const LEGEND_Y = 202;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

const workerX = (worker: number) => WORKER.x0 + worker * WORKER.step;

function cellBox(customer: number) {
  const { col, row } = cellOf(customer, COLUMNS);
  return { x: GRID_X0 + col * (CELL.w + CELL.gapX), y: CELL.y0 + row * (CELL.h + CELL.gapY) };
}

function cellFill(tone: Tone): { fill: string; stroke: string } {
  if (tone === "fail" || tone === "block" || tone === "probe")
    return { fill: STATE[tone].soft, stroke: STATE[tone].strong };
  return { fill: PAPER, stroke: GRID };
}

/** Rough text width at size 10: Hangul is about square, Latin about 0.58 em. */
const textWidth = (text: string) =>
  [...text].reduce((sum, ch) => sum + (/[가-힣]/.test(ch) ? 10 : 5.8), 0);

interface LegendItem {
  readonly key: string;
  readonly label: string;
  readonly fill: string;
  readonly stroke: string;
  readonly dashed?: boolean;
}

/** Legend items laid out left to right, centred on the stage. */
function legendItems(items: readonly LegendItem[]): (LegendItem & { readonly x: number })[] {
  const widths = items.map((item) => 19 + textWidth(item.label));
  const gap = 14;
  const total = widths.reduce((sum, w) => sum + w, 0) + gap * (items.length - 1);
  let x = (WIDTH - total) / 2;
  return items.map((item, index) => {
    const placed = { ...item, x };
    x += (widths[index] ?? 0) + gap;
    return placed;
  });
}

/**
 * One fixed run of the shuffle sharding model, looping like a card thumbnail with no controls:
 * the eight workers on top, the 28 customers as a grid below. Each customer's cell carries a
 * mark per worker (filled for the workers in its hand) and turns blue, amber or red with how its
 * requests fare. The poison request travels from its customer to the worker it will stop. The
 * caption names what the run is doing; the tally of customers appears once it ends.
 */
export function ShuffleShardingScene({ scene }: { readonly scene: ShuffleScene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const sim = replay(scene.params, time);
  const ended = time >= scene.runMs;
  const poison = scene.params.poisonCustomer;
  const poisonBox = cellBox(poison);
  const flights = sim.inFlight();
  const down = sim.downCount();

  const laneTo = (worker: number): Point[] => [
    [poisonBox.x + CELL.w / 2, poisonBox.y],
    [workerX(worker), WORKER.y + WORKER.h / 2 + 2],
  ];

  const counts = sim.counts();
  const tally = STATES.filter((state) => counts[state] > 0)
    .map((state) => `${copy.state[state]} ${counts[state]}`)
    .join(", ");
  const flight = flights[0];
  const caption = flight
    ? copy.story.sending(flight.worker)
    : down > 0
      ? copy.story.crashed(down)
      : copy.story.healthy;

  const legend = legendItems([
    ...STATES.map((state) => ({
      key: state,
      label: copy.state[state],
      ...cellFill(STATE_TONE[state]),
    })),
    { key: "poison", label: copy.poison, fill: PAPER, stroke: STATE.fail.strong, dashed: true },
  ]);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {ended ? (
        <Label
          x={10}
          y={14}
          anchor="start"
          size={12}
          weight={700}
          tone={counts.down > 0 ? "fail" : "on"}
        >
          {copy.story.outcome(tally)}
        </Label>
      ) : (
        <Label x={10} y={14} anchor="start" size={11} tone={flight ? "fail" : "on"}>
          {caption}
        </Label>
      )}

      {flights.map((f) => (
        <g key={`${f.worker}`}>
          <Lane points={laneTo(f.worker)} tone="fail" weight={1.2} dashed />
          <Packet points={laneTo(f.worker)} t={f.t} tone="fail" r={3.5} />
        </g>
      ))}

      {Array.from({ length: scene.params.workers }, (_, worker) => (
        <Node
          key={worker}
          x={workerX(worker)}
          y={WORKER.y}
          w={WORKER.w}
          h={WORKER.h}
          radius={5}
          role="worker"
          label={copy.worker(worker)}
          fontSize={10}
          {...(sim.isDown(worker) ? { tone: "fail" as const } : {})}
        />
      ))}

      {Array.from({ length: CUSTOMERS }, (_, customer) => {
        const { x, y } = cellBox(customer);
        const state = sim.customerState(customer);
        const { fill, stroke } = cellFill(STATE_TONE[state]);
        const isPoison = customer === poison;
        return (
          <g key={customer}>
            <rect
              x={x}
              y={y}
              width={CELL.w}
              height={CELL.h}
              rx={4}
              fill={fill}
              stroke={isPoison ? STATE.fail.strong : stroke}
              strokeWidth={isPoison ? 1.6 : 1}
              strokeDasharray={isPoison ? "3 2" : undefined}
            />
            <Cells
              x={x + 4}
              y={y + CELL.h - 9}
              w={CELL.w - 8}
              h={5}
              slots={scene.params.workers}
              gap={1}
              tones={handTones(sim, customer)}
            />
          </g>
        );
      })}

      {legend.map((item) => (
        <g key={item.key}>
          <rect
            x={item.x}
            y={LEGEND_Y - 5}
            width={14}
            height={10}
            rx={2}
            fill={item.fill}
            stroke={item.stroke}
            strokeDasharray={item.dashed ? "3 2" : undefined}
          />
          <Label x={item.x + 19} y={LEGEND_Y} anchor="start" size={10}>
            {item.label}
          </Label>
        </g>
      ))}
    </Diagram>
  );
}
