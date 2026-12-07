import { COPY } from "@/entities/pattern/catalog/hexagonal-architecture/copy";
import {
  CASE_IDS,
  passedOf,
  SIZE,
  SUITES,
  SWAP,
} from "@/entities/pattern/catalog/hexagonal-architecture/recordedRuns";
import {
  adapterCentre,
  callPath,
  hexagonPoints,
  portAt,
  type HexLayout,
  type Side,
} from "@/entities/pattern/catalog/hexagonal-architecture/stage";
import {
  HOLD_MS,
  sceneRunMs,
  type HexSceneSpec,
} from "@/entities/pattern/catalog/hexagonal-architecture/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Node, Packet } from "@/shared/sim/diagram";
import { pathD } from "@/shared/sim/geometry";
import { INK, ROLE_FILL, toneColor, type Role, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 220;
const LAYOUT: HexLayout = { cx: 176, cy: 104, r: 58, gap: 12 };
const ADAPTER_W = 64;
const ADAPTER_H = 24;

type Copy = (typeof COPY)[keyof typeof COPY];

/** One recorded run, looping with no controls. */
export function HexagonalArchitectureScene({ scene }: { readonly scene: HexSceneSpec }) {
  const copy = COPY[useLocale()];
  const runMs = sceneRunMs(scene);
  const time = useLoopTime(runMs + HOLD_MS, runMs);
  const progress = Math.min(time, runMs) / runMs;
  const ended = time >= runMs;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene.kind === "tests" ? (
        <TestsScene copy={copy} suites={scene.suites} progress={progress} />
      ) : scene.kind === "hexagon" ? (
        <HexScene copy={copy} mode={scene.mode} progress={progress} ended={ended} />
      ) : (
        <BarsScene copy={copy} set={scene.set} progress={progress} ended={ended} />
      )}
    </Diagram>
  );
}

function TestsScene({
  copy,
  suites,
  progress,
}: {
  readonly copy: Copy;
  readonly suites: readonly (keyof typeof SUITES)[];
  readonly progress: number;
}) {
  const left = 112;
  const colW = (WIDTH - left - 8) / suites.length;
  const rowY = (i: number) => 52 + i * 20;
  const shown = Math.floor(progress * (CASE_IDS.length + 1));
  return (
    <g>
      {CASE_IDS.map((id, i) => (
        <Label key={id} x={left - 8} y={rowY(i)} anchor="end" size={10}>
          {copy.cases[id]}
        </Label>
      ))}
      {suites.map((name, col) => {
        const suite = SUITES[name];
        const x = left + colW * (col + 0.5);
        const done = shown > CASE_IDS.length - 1;
        const passed = passedOf(suite);
        const [line1, line2] = copy.suites[name];
        const tone: Tone = passed === CASE_IDS.length ? "probe" : "fail";
        return (
          <g key={name}>
            <Label x={x} y={14} size={10} weight={600} tone="on">
              {line1}
            </Label>
            <Label x={x} y={27} size={9}>
              {line2}
            </Label>
            {CASE_IDS.map((id, i) => {
              if (i >= shown) return null;
              const outcome = suite.cases[id];
              const pass = outcome === "pass";
              return (
                <g key={id}>
                  <circle
                    cx={x - 10}
                    cy={rowY(i)}
                    r={5}
                    fill={pass ? toneColor("probe") : toneColor("fail")}
                  />
                  {pass ? null : (
                    <Label x={x - 1} y={rowY(i)} anchor="start" size={8} mono tone="fail">
                      {copy.failCode[outcome]}
                    </Label>
                  )}
                </g>
              );
            })}
            {done ? (
              <g>
                <Label x={x} y={180} size={14} weight={700} mono tone={tone}>
                  {copy.passed(passed)}
                </Label>
                {"medianMs" in suite ? (
                  <Label x={x} y={198} size={9} mono>
                    {copy.ms(Math.round(suite.medianMs * 10) / 10)}
                  </Label>
                ) : null}
              </g>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

interface Plug {
  readonly side: Side;
  readonly label: string;
  readonly role: Role;
}

function HexScene({
  copy,
  mode,
  progress,
  ended,
}: {
  readonly copy: Copy;
  readonly mode: "test" | "drivers";
  readonly progress: number;
  readonly ended: boolean;
}) {
  const drivers: Plug[] =
    mode === "test"
      ? [{ side: "left", label: copy.adapters.test, role: "client" }]
      : [
          { side: "leftTop", label: copy.adapters.http, role: "client" },
          { side: "leftBottom", label: copy.adapters.cli, role: "client" },
        ];
  const driven: Plug[] =
    mode === "test"
      ? [
          { side: "rightTop", label: copy.adapters.memory, role: "store" },
          { side: "rightBottom", label: copy.adapters.fake, role: "service" },
        ]
      : [
          { side: "rightTop", label: copy.adapters.sqlite, role: "store" },
          { side: "rightBottom", label: copy.adapters.payments, role: "service" },
        ];
  const share = 1 / drivers.length;
  const active = Math.min(drivers.length - 1, Math.floor(progress / share));
  const local = (progress - active * share) / share;
  const path = callPath(
    LAYOUT,
    drivers[active]?.side ?? "left",
    driven.map((plug) => plug.side),
  );
  const results = [copy.driverResult.http, copy.driverResult.cli];
  return (
    <g>
      <path
        d={`${pathD(hexagonPoints(LAYOUT))}Z`}
        fill={ROLE_FILL.service}
        stroke={INK}
        strokeWidth={1.4}
      />
      <Label x={LAYOUT.cx} y={LAYOUT.cy - 6} size={12} weight={700} tone="on">
        {copy.core}
      </Label>
      <Label x={LAYOUT.cx} y={LAYOUT.cy + 9} size={9} mono>
        {copy.coreSub}
      </Label>
      {[...drivers, ...driven].map((plug) => {
        const port = portAt(LAYOUT, plug.side).at;
        const [x, y] = adapterCentre(LAYOUT, plug.side, ADAPTER_W);
        return (
          <g key={plug.side}>
            <path
              d={`M${port[0]} ${port[1]}H${x + (port[0] < x ? -ADAPTER_W / 2 : ADAPTER_W / 2)}`}
              stroke={INK}
              strokeWidth={1.2}
            />
            <rect x={port[0] - 3} y={port[1] - 3} width={6} height={6} fill={INK} />
            <Node
              x={x}
              y={y}
              w={ADAPTER_W}
              h={ADAPTER_H}
              role={plug.role}
              label={plug.label}
              fontSize={10}
              radius={6}
            />
          </g>
        );
      })}
      {driven.map((plug, index) => {
        const port = portAt(LAYOUT, plug.side).at;
        return (
          <Label
            key={plug.side}
            x={port[0] + 6}
            y={port[1] + (index === 0 ? -21 : 21)}
            anchor="start"
            size={8}
            mono
          >
            {index === 0 ? copy.ports.store : copy.ports.payments}
          </Label>
        );
      })}
      {mode === "drivers"
        ? drivers.map((plug, index) => {
            const [x, y] = adapterCentre(LAYOUT, plug.side, ADAPTER_W);
            const done = ended || index < active || (index === active && local >= 0.98);
            return done ? (
              <Label
                key={plug.side}
                x={x}
                y={y + (index === 0 ? -22 : 22)}
                size={9}
                mono
                tone="probe"
              >
                {results[index]}
              </Label>
            ) : null;
          })
        : null}
      {ended ? null : <Packet points={path} t={Math.min(local, 1)} r={4} />}
      {ended ? (
        <Label x={WIDTH / 2} y={HEIGHT - 12} size={12} weight={700} tone="probe">
          {mode === "test"
            ? copy.hexOutcome.test(SUITES.hexUnit.medianMs)
            : copy.hexOutcome.drivers}
        </Label>
      ) : null}
    </g>
  );
}

interface Bar {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly text: string;
  readonly tone: Tone;
}

function BarsScene({
  copy,
  set,
  progress,
  ended,
}: {
  readonly copy: Copy;
  readonly set: "swap" | "size";
  readonly progress: number;
  readonly ended: boolean;
}) {
  const bars: Bar[] =
    set === "swap"
      ? [
          {
            key: "direct",
            label: copy.swap.rows.direct,
            value: SWAP.direct.added + SWAP.direct.removed,
            text: `+${SWAP.direct.added} / -${SWAP.direct.removed}`,
            tone: "block",
          },
          {
            key: "core",
            label: copy.swap.rows.core,
            value: SWAP.hex.coreLines,
            text: String(SWAP.hex.coreLines),
            tone: "probe",
          },
          {
            key: "main",
            label: copy.swap.rows.main,
            value: SWAP.hex.mainAdded + SWAP.hex.mainRemoved,
            text: `+${SWAP.hex.mainAdded} / -${SWAP.hex.mainRemoved}`,
            tone: "probe",
          },
          {
            key: "adapter",
            label: copy.swap.rows.adapter,
            value: SWAP.hex.newAdapterLines,
            text: `+${SWAP.hex.newAdapterLines}`,
            tone: "probe",
          },
        ]
      : [
          {
            key: "direct",
            label: copy.size.rows.direct,
            value: SIZE.direct.lines,
            text: `${copy.size.files(SIZE.direct.files)}, ${copy.size.lines(SIZE.direct.lines)}`,
            tone: "on",
          },
          {
            key: "hex",
            label: copy.size.rows.hex,
            value: SIZE.hex.lines,
            text: `${copy.size.files(SIZE.hex.files)}, ${copy.size.lines(SIZE.hex.lines)}`,
            tone: "block",
          },
          {
            key: "core",
            label: copy.size.rows.core,
            value: SIZE.hex.coreLines,
            text: copy.size.lines(SIZE.hex.coreLines),
            tone: "probe",
          },
        ];
  const max = Math.max(...bars.map((bar) => bar.value));
  const x0 = 130;
  const span = 90;
  const grow = Math.min(1, progress / 0.8);
  return (
    <g>
      <Label x={14} y={16} anchor="start" size={11} weight={600} tone="on">
        {set === "swap" ? copy.swap.title : copy.size.title}
      </Label>
      {bars.map((bar, index) => {
        const y = 52 + index * 30;
        const w = (bar.value / max) * span * grow;
        return (
          <g key={bar.key}>
            <Label x={x0 - 8} y={y} anchor="end" size={10}>
              {bar.label}
            </Label>
            <rect
              x={x0}
              y={y - 6}
              width={Math.max(w, 1.5)}
              height={12}
              rx={2}
              fill={toneColor(bar.tone === "on" ? "idle" : bar.tone)}
            />
            {grow >= 1 ? (
              <Label x={x0 + w + 6} y={y} anchor="start" size={9} mono tone={bar.tone}>
                {bar.text}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 12} y={HEIGHT - 14} anchor="end" size={11} weight={700} tone="probe">
          {set === "swap"
            ? copy.swap.outcome
            : copy.size.outcome(
                Math.round(SUITES.direct.medianMs * 10) / 10,
                Math.round(SUITES.hexIntegration.medianMs * 10) / 10,
              )}
        </Label>
      ) : null}
    </g>
  );
}
