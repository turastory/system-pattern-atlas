import { COPY } from "@/entities/pattern/catalog/dependency-injection/copy";
import { RECORDED, TESTS } from "@/entities/pattern/catalog/dependency-injection/recordedRuns";
import {
  foundAt,
  outcomeOf,
  recordedResults,
  SCENES,
  STAGES,
  type SceneId,
  type TestRow,
  type Wiring,
} from "@/entities/pattern/catalog/dependency-injection/simulation";
import { momentAt, playMs } from "@/entities/pattern/catalog/dependency-injection/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, STATE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 250;
const HOLD_MS = 1_800;

type Copy = (typeof COPY)[keyof typeof COPY];

function NodeBox({
  x,
  y,
  w,
  h,
  label,
  fill,
  tone,
  dashed = false,
  size = 9,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly label: string;
  readonly fill: string;
  readonly tone?: Tone;
  readonly dashed?: boolean;
  readonly size?: number;
}) {
  const state = tone === "fail" || tone === "block" || tone === "probe" ? tone : undefined;
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={5}
        fill={state ? STATE[state].soft : fill}
        stroke={state ? STATE[state].strong : INK}
        strokeWidth={state ? 1.5 : 1.1}
        strokeDasharray={dashed ? "4 3" : undefined}
      />
      <Label x={x + w / 2} y={y + h / 2} size={size} weight={600} tone={state ?? "on"} mono>
        {label}
      </Label>
    </g>
  );
}

/* ---------- Tests: a service, its three dependencies, a row of cells per wiring ---------- */

function TestsScene({
  id,
  copy,
  time,
}: {
  readonly id: "hidden" | "injected";
  readonly copy: Copy;
  readonly time: number;
}) {
  const rows: readonly TestRow[] = SCENES[id].rows;
  const length = playMs(id);
  const { done } = momentAt(id, Math.min(time, length));
  const ended = time >= length;
  const row = Math.min(rows.length - 1, Math.floor(done / TESTS.length));
  const current = ended ? undefined : TESTS[done % TESTS.length];
  const hidden = id === "hidden";
  const deps = hidden ? copy.deps.hidden : row === 0 ? copy.deps.fakes : copy.deps.real;
  const lines = hidden ? copy.hiddenLines : copy.injectedLines;
  const infraMissing = hidden && rows[row] === "hiddenNoInfra";
  const outcome = outcomeOf(id);
  return (
    <>
      {current ? (
        <Label x={10} y={25} anchor="start" size={10}>
          {copy.running(copy.test[current])}
        </Label>
      ) : null}
      <rect
        x={14}
        y={42}
        width={156}
        height={80}
        rx={6}
        fill={ROLE_FILL.service}
        stroke={INK}
        strokeWidth={1.2}
      />
      <Label x={92} y={55} size={10} weight={700} tone="on" mono>
        SignupService
      </Label>
      {lines.map((line, i) => (
        <text
          key={line}
          x={26}
          y={74 + i * 16}
          fontSize={8.5}
          dominantBaseline="middle"
          fill={INK}
          className="font-mono"
          xmlSpace="preserve"
        >
          {line}
        </text>
      ))}
      {deps.map((dep, i) => {
        const y = 44 + i * 27;
        const missing = infraMissing && i < 2;
        return (
          <g key={dep}>
            <Lane
              points={
                hidden
                  ? [
                      [170, 74 + i * 16],
                      [212, y + 11],
                    ]
                  : [
                      [212, y + 11],
                      [172, 82],
                    ]
              }
              tone={missing ? "fail" : "on"}
              weight={1.2}
              dashed={missing}
            />
            <NodeBox
              x={214}
              y={y}
              w={126}
              h={22}
              label={missing ? `${dep} ${copy.missing}` : dep}
              fill={hidden ? ROLE_FILL.store : ROLE_FILL.cache}
              tone={missing ? "fail" : undefined}
              dashed={missing}
              size={8.5}
            />
          </g>
        );
      })}
      {rows.map((name, r) => {
        const y = 146 + r * 40;
        const results = recordedResults(name);
        const shown = Math.max(0, Math.min(TESTS.length, done - r * TESTS.length));
        const tones: Tone[] = results.slice(0, shown).map((pass) => (pass ? "on" : "fail"));
        const passed = results.slice(0, shown).filter(Boolean).length;
        const median =
          "medianMs" in RECORDED.ts[name]
            ? (RECORDED.ts[name] as { medianMs: number }).medianMs
            : null;
        return (
          <g key={name}>
            <Label x={14} y={y + 7} anchor="start" size={9.5} tone="on">
              {copy.row[name]}
            </Label>
            {median !== null && shown === TESTS.length ? (
              <Label x={14} y={y + 21} anchor="start" size={8} mono>
                {copy.median(median)}
              </Label>
            ) : null}
            <Cells x={136} y={y} w={168} h={14} slots={TESTS.length} tones={tones} gap={3} />
            <Label
              x={312}
              y={y + 7}
              anchor="start"
              size={10}
              weight={700}
              mono
              tone={passed < shown ? "fail" : "on"}
            >
              {`${passed}/${TESTS.length}`}
            </Label>
          </g>
        );
      })}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={WIDTH - 10}
          y={HEIGHT - 10}
          anchor="end"
          size={11.5}
          weight={700}
          tone={hidden ? "fail" : "probe"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </>
  );
}

/* ---------- Swap: the composition root picks a new mailer ---------- */

const SERVICES = ["SignupService", "PasswordResetService", "InviteService"] as const;

function SwapScene({ copy, time }: { readonly copy: Copy; readonly time: number }) {
  const length = playMs("root");
  const { done } = momentAt("root", Math.min(time, length));
  const ended = time >= length;
  const step = ended ? null : done;
  const swapped = done >= 2;
  const { swap } = RECORDED;
  return (
    <>
      {step !== null ? (
        <Label x={10} y={25} anchor="start" size={10}>
          {copy.swap.steps[step]}
        </Label>
      ) : null}
      <NodeBox
        x={14}
        y={44}
        w={84}
        h={138}
        label=""
        fill={ROLE_FILL.gate}
        tone={done >= 1 ? "probe" : undefined}
      />
      <Label x={56} y={104} size={10} weight={700} tone={done >= 1 ? "probe" : "on"} mono>
        {copy.root}
      </Label>
      <Label x={56} y={120} size={8.5}>
        {copy.rootRole}
      </Label>
      {SERVICES.map((name, i) => {
        const y = 52 + i * 46;
        const got = done >= 3 + i;
        return (
          <g key={name}>
            <Lane
              points={[
                [98, y + 14],
                [124, y + 14],
              ]}
              tone="idle"
              weight={1}
              dashed
            />
            <Lane
              points={[
                [270, 113],
                [246, y + 14],
              ]}
              tone={got ? "probe" : "on"}
              weight={got ? 1.8 : 1.2}
            />
            <NodeBox
              x={126}
              y={y}
              w={118}
              h={28}
              label={name}
              fill={ROLE_FILL.service}
              tone={got ? "probe" : undefined}
              size={8.5}
            />
          </g>
        );
      })}
      <NodeBox
        x={272}
        y={99}
        w={70}
        h={28}
        label={swapped ? "OutboxMailer" : "HttpMailer"}
        fill={ROLE_FILL.queue}
        tone={swapped ? "probe" : undefined}
        size={8}
      />
      {ended ? (
        <>
          <Label x={14} y={202} anchor="start" size={9.5} mono tone="probe">
            {copy.swap.injected(swap.injectedFilesEdited.length, swap.injectedFilesAdded.length)}
          </Label>
          <Label x={14} y={218} anchor="start" size={9.5} mono tone="block">
            {copy.swap.hidden(swap.hiddenFilesEdited.length, swap.hiddenFilesAdded.length)}
          </Label>
          <Label x={WIDTH - 10} y={HEIGHT - 10} anchor="end" size={11.5} weight={700} tone="probe">
            {copy.outcome["one-file"]}
          </Label>
        </>
      ) : null}
    </>
  );
}

/* ---------- Wiring: where each wiring finds the missing dependency ---------- */

const X0 = 104;
const STEP = 24;

function WiringScene({
  id,
  copy,
  time,
}: {
  readonly id: "container" | "locator";
  readonly copy: Copy;
  readonly time: number;
}) {
  const rows: readonly Wiring[] = SCENES[id].rows;
  const length = playMs(id);
  const { done } = momentAt(id, Math.min(time, length));
  const ended = time >= length;
  const outcome = outcomeOf(id);
  const stage = ended ? undefined : STAGES[done];
  return (
    <>
      {stage ? (
        <Label x={10} y={25} anchor="start" size={10}>
          {copy.stageCaption(stage)}
        </Label>
      ) : null}
      {STAGES.map((name, i) => {
        const x = X0 + i * STEP + 11;
        const request = i >= 2 ? RECORDED.wiring.requests[i - 2] : undefined;
        return (
          <g key={name}>
            <Label x={x} y={50} size={8} tone={i < done ? "on" : "idle"}>
              {copy.stage[name] ?? String(i - 1)}
            </Label>
            {request === "invite" ? (
              <Label x={x} y={63} size={7} tone="idle">
                {copy.invite}
              </Label>
            ) : null}
          </g>
        );
      })}
      {rows.map((wiring, r) => {
        const y = 74 + r * 28;
        const at = foundAt(wiring);
        const tones: Tone[] = STAGES.slice(0, Math.min(done, at + 1)).map((_, i) =>
          i === at ? "fail" : "on",
        );
        return (
          <g key={wiring}>
            <Label x={14} y={y + 8} anchor="start" size={9.5} tone="on">
              {copy.wiring[wiring]}
            </Label>
            <Cells
              x={X0}
              y={y}
              w={STAGES.length * STEP - 2}
              h={16}
              slots={STAGES.length}
              tones={tones}
              gap={2}
            />
          </g>
        );
      })}
      {rows.map((wiring, r) => {
        const at = foundAt(wiring);
        if (done <= at) return null;
        const text =
          wiring === "locator"
            ? copy.found.locator(RECORDED.wiring.locatorFailedAt)
            : copy.found[wiring];
        return (
          <Label key={wiring} x={14} y={170 + r * 16} anchor="start" size={9} mono tone="fail">
            {text}
          </Label>
        );
      })}
      {ended && outcome !== "unexpected" ? (
        <Label x={WIDTH - 10} y={HEIGHT - 10} anchor="end" size={11.5} weight={700} tone="block">
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </>
  );
}

/** One chapter's scene: a fixed replay of the recorded runs, one beat at a time. */
export function DependencyInjectionScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const length = playMs(scene);
  const time = useLoopTime(length + HOLD_MS, length);
  const kind = SCENES[scene].kind;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={10} y={10} anchor="start" size={9.5} weight={600} tone="on" mono>
        {copy.setup[scene]}
      </Label>
      {kind === "tests" ? (
        <TestsScene id={scene as "hidden" | "injected"} copy={copy} time={time} />
      ) : kind === "swap" ? (
        <SwapScene copy={copy} time={time} />
      ) : (
        <WiringScene id={scene as "container" | "locator"} copy={copy} time={time} />
      )}
    </Diagram>
  );
}
