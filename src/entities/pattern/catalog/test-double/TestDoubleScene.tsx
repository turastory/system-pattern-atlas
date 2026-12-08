import { COPY } from "@/entities/pattern/catalog/test-double/copy";
import {
  RECORDED,
  TRANSFER_CALLS,
  type Suite,
} from "@/entities/pattern/catalog/test-double/recordedRuns";
import {
  cellsOf,
  GRID,
  KINDS,
  LAB_DOUBLE,
  type SceneId,
} from "@/entities/pattern/catalog/test-double/simulation";
import { cellTone, litCount } from "@/entities/pattern/catalog/test-double/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];
interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

/** One chapter's scene, looping with no controls. */
export function TestDoubleScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "seam":
      return <SeamScene {...props} />;
    case "kinds":
      return <KindsScene {...props} />;
    case "mock":
      return <MockScene {...props} />;
    case "drift":
    case "fake":
    case "refactor":
      return <GridScene {...props} scene={scene} />;
  }
}

function Box({
  x,
  y,
  w,
  h,
  tone,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly tone?: Tone;
}) {
  const state = tone === "fail" || tone === "block" || tone === "probe";
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={4}
      fill={state ? toneColor(tone) : ROLE_FILL.worker}
      fillOpacity={state ? 0.16 : 1}
      stroke={state ? toneColor(tone) : INK}
      strokeWidth={state ? 1.4 : 1}
    />
  );
}

function Summary({
  text,
  tone,
  y,
}: {
  readonly text: string;
  readonly tone: Tone;
  readonly y: number;
}) {
  return (
    <Label x={WIDTH - 10} y={y} anchor="end" size={11} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

/* ---------- Chapter 1: doubles go in through the seam ---------- */

const PORTS = [
  { port: "store", double: "store.Fake" },
  { port: "notifier", double: "spyNotifier" },
  { port: "audit", double: "dummyAudit" },
] as const;

function SeamScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(PORTS.length, share);
  const v1 = RECORDED.runs.v1;
  const total = v1.mock.tests + v1.fake.tests + v1.real.tests + v1.generated.tests;
  const height = 196;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={9} mono tone="on">
        {copy.seamCall}
      </Label>
      <Box x={12} y={70} w={92} h={52} />
      <Label x={58} y={96} size={10} weight={700} tone="on">
        {copy.wallet}
      </Label>
      {PORTS.map(({ port, double }, index) => {
        const y = 50 + index * 46;
        const on = index < lit;
        return (
          <g key={port}>
            <line x1={104} y1={96} x2={124} y2={y} stroke={WIRE} strokeWidth={1} />
            <Label x={128} y={y} anchor="start" size={8.5} mono tone="on">
              {copy.ports[port]}
            </Label>
            <Box x={206} y={y - 13} w={134} h={26} tone={on ? "on" : undefined} />
            <Label x={273} y={y} size={8.5} mono={on} tone={on ? "on" : "idle"}>
              {on ? double : copy.real}
            </Label>
          </g>
        );
      })}
      {ended ? <Summary y={height - 12} tone="on" text={copy.seamSummary(total)} /> : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: five kinds ---------- */

function KindsScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(KINDS.length, share);
  const height = 214;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={9.5} weight={600} tone="on">
        {copy.kindsHead}
      </Label>
      {KINDS.map((kind, index) => {
        const y = 32 + index * 30;
        const on = index < lit;
        const tone: Tone | undefined = on ? (kind === "mock" ? "block" : "on") : undefined;
        return (
          <g key={kind}>
            <Box x={12} y={y} w={328} h={24} tone={tone} />
            <Label x={22} y={y + 12} anchor="start" size={9.5} weight={700} tone="on">
              {copy.kinds[kind]}
            </Label>
            <Label x={84} y={y + 12} anchor="start" size={8.5} mono tone="on">
              {LAB_DOUBLE[kind]}
            </Label>
            {on ? (
              <Label x={330} y={y + 12} anchor="end" size={9} weight={600} tone={tone}>
                {copy.does[kind]}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? <Summary y={height - 12} tone="block" text={copy.kindsSummary} /> : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: the mock's expected calls ---------- */

function MockScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(TRANSFER_CALLS.expected.length, share);
  const height = 184;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={9.5} weight={700} tone="block">
        {copy.expected}
      </Label>
      <Label x={186} y={16} anchor="start" size={9.5} weight={700} tone="on">
        {copy.actual}
      </Label>
      {TRANSFER_CALLS.expected.map((want, index) => {
        const y = 30 + index * 28;
        const on = index < lit;
        const got = TRANSFER_CALLS.v1[index] ?? "";
        const tone: Tone | undefined = on ? (got === want ? "on" : "fail") : undefined;
        return (
          <g key={want}>
            <Box x={12} y={y} w={156} h={22} tone={tone} />
            <Label x={20} y={y + 11} anchor="start" size={8.5} mono tone="on">
              {want}
            </Label>
            {on ? (
              <g>
                <Label x={177} y={y + 11} size={10} weight={700} tone={tone}>
                  =
                </Label>
                <Box x={186} y={y} w={156} h={22} tone={tone} />
                <Label x={194} y={y + 11} anchor="start" size={8.5} mono tone="on">
                  {got}
                </Label>
              </g>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <Summary
          y={height - 12}
          tone="on"
          text={copy.mockSummary(TRANSFER_CALLS.expected.length)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapters 4 to 6: suites of one state ---------- */

const CELL = 18;
const CELL_GAP = 6;
const CELL_X = 128;

function GridScene({
  copy,
  share,
  ended,
  scene,
}: SceneProps & { readonly scene: "drift" | "fake" | "refactor" }) {
  const { state, suites } = GRID[scene];
  const rows = suites.map((suite: Suite) => ({ suite, cells: cellsOf(state, suite) }));
  const total = rows.reduce((sum, row) => sum + row.cells.length, 0);
  const lit = litCount(total, share);
  const height = 196;
  const starts = rows.map((_, row) =>
    rows.slice(0, row).reduce((sum, earlier) => sum + earlier.cells.length, 0),
  );
  const why =
    scene === "refactor" ? (RECORDED.why["v1-refactor"]?.["mock/Transfer"] ?? "") : undefined;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={9.5} weight={700} tone="block">
        {copy.states[state]}
      </Label>
      {rows.map(({ suite, cells }, row) => {
        const y = 36 + row * 36;
        const failed = cells.filter((cell) => cell.failed).length;
        const start = starts[row] ?? 0;
        const done = lit >= start + cells.length;
        return (
          <g key={suite}>
            <Label x={12} y={y + CELL / 2} anchor="start" size={9} weight={600} tone="on">
              {copy.suites[suite]}
            </Label>
            {cells.map((cell, i) => {
              const tone = cellTone(cell.failed, start + i < lit);
              return (
                <rect
                  key={cell.name}
                  x={CELL_X + i * (CELL + CELL_GAP)}
                  y={y}
                  width={CELL}
                  height={CELL}
                  rx={3}
                  fill={tone ? toneColor(tone) : ROLE_FILL.worker}
                  fillOpacity={tone ? 0.35 : 1}
                  stroke={tone ? toneColor(tone) : INK}
                  strokeWidth={tone ? 1.4 : 0.8}
                />
              );
            })}
            {done ? (
              <Label
                x={340}
                y={y + CELL / 2}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={failed > 0 ? "fail" : "on"}
              >
                {copy.result(failed, cells.length)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <g>
          {scene === "drift" ? (
            <Label x={12} y={150} anchor="start" size={8.5} tone="on">
              {copy.sameMock}
            </Label>
          ) : null}
          {why ? (
            <Label x={12} y={150} anchor="start" size={8} mono tone="fail">
              {why}
            </Label>
          ) : null}
          <Summary
            y={height - 12}
            tone={scene === "fake" ? "on" : "fail"}
            text={
              scene === "drift"
                ? copy.driftSummary
                : scene === "fake"
                  ? copy.fakeSummary
                  : copy.refactorSummary
            }
          />
        </g>
      ) : null}
    </Diagram>
  );
}
