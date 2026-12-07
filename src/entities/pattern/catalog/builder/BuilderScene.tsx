import { COPY } from "@/entities/pattern/catalog/builder/copy";
import {
  RECORDED,
  VARIANTS,
  ZERO_RETRY_SITES,
  type Variant,
} from "@/entities/pattern/catalog/builder/recordedRuns";
import {
  extraNs,
  siteCells,
  valuesWritten,
  zeroRetryOutcome,
  type SceneId,
  type SiteCell,
} from "@/entities/pattern/catalog/builder/simulation";
import { barWidth, EVENT_AT, litCount } from "@/entities/pattern/catalog/builder/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { INK, PAPER, ROLE_FILL, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene, looping with no controls. */
export function BuilderScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "positional":
      return <PositionalScene {...props} />;
    case "addParam":
      return <AddParamScene {...props} />;
    case "config":
      return <ConfigScene {...props} />;
    case "builder":
      return <BuilderChainScene {...props} />;
    case "bench":
      return <BenchScene {...props} />;
    case "tsOptions":
      return <TsOptionsScene {...props} />;
  }
}

interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

function Box({
  x,
  y,
  w,
  h,
  role = "service",
  tone,
  children,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly role?: keyof typeof ROLE_FILL;
  readonly tone?: Tone;
  readonly children?: React.ReactNode;
}) {
  const state = tone === "fail" || tone === "block" || tone === "probe";
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={5}
        fill={state ? toneColor(tone) : ROLE_FILL[role]}
        fillOpacity={state ? 0.16 : 1}
        stroke={state ? toneColor(tone) : INK}
        strokeWidth={state ? 1.5 : 1}
      />
      {children}
    </g>
  );
}

/** The library box at the top of the call-site scenes. */
function LibraryBox({ text, tone }: { readonly text: string; readonly tone?: Tone }) {
  return (
    <Box x={12} y={8} w={WIDTH - 24} h={24} role="store" tone={tone}>
      <Label x={WIDTH / 2} y={20} size={7.5} mono tone="on">
        {text}
      </Label>
    </Box>
  );
}

const CELL_W = 80;
const CELL_H = 40;
const cellX = (index: number) => 8 + (index % 4) * 86;
const cellY = (index: number, top: number) => top + Math.floor(index / 4) * 48;

/** One call site: its service name, the values it writes, and a line under the name once lit. */
function SiteBox({
  cell,
  index,
  top,
  tone,
  showSlots = true,
  note,
}: {
  readonly cell: SiteCell;
  readonly index: number;
  readonly top: number;
  readonly tone?: Tone;
  readonly showSlots?: boolean;
  readonly note?: string;
}) {
  const x = cellX(index);
  const y = cellY(index, top);
  return (
    <Box x={x} y={y} w={CELL_W} h={CELL_H} role="worker" tone={tone}>
      <Label x={x + CELL_W / 2} y={y + 11} size={8} mono tone="on">
        {cell.service}
      </Label>
      {showSlots
        ? cell.slots.map((slot, s) => (
            <rect
              key={s}
              x={x + 7 + s * 11}
              y={y + 23}
              width={8}
              height={8}
              rx={1.5}
              fill={slot === "wanted" ? INK : PAPER}
              stroke={slot === "wanted" ? INK : WIRE}
              strokeWidth={0.8}
            />
          ))
        : null}
      {note ? (
        <Label x={x + CELL_W / 2} y={y + 28} size={8} mono weight={700} tone={tone ?? "on"}>
          {note}
        </Label>
      ) : null}
    </Box>
  );
}

function Summary({
  text,
  y,
  tone,
}: {
  readonly text: string;
  readonly y: number;
  readonly tone: Tone;
}) {
  return (
    <Label x={WIDTH - 10} y={y} anchor="end" size={11} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

/* ---------- Chapter 1: every positional call site writes every setting ---------- */

function PositionalScene({ copy, share, ended }: SceneProps) {
  const cells = siteCells("positional");
  const lit = litCount(cells.length, share);
  const top = 42;
  const height = 222;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <LibraryBox text={copy.positionalSig} />
      {cells.map((cell, index) => (
        <SiteBox key={cell.service} cell={cell} index={index} top={top} showSlots={index < lit} />
      ))}
      <rect x={12} y={188} width={8} height={8} rx={1.5} fill={INK} />
      <Label x={24} y={192} anchor="start" size={8.5} tone="on">
        {copy.wanted}
      </Label>
      <rect x={118} y={188} width={8} height={8} rx={1.5} fill={PAPER} stroke={WIRE} />
      <Label x={130} y={192} anchor="start" size={8.5} tone="on">
        {copy.filled}
      </Label>
      {ended ? (
        <Summary
          text={copy.valuesSummary(valuesWritten("positional"), valuesWritten("builder"))}
          y={height - 12}
          tone="block"
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: a new constructor argument breaks every call site ---------- */

function AddParamScene({ copy, share, ended }: SceneProps) {
  const cells = siteCells("positional");
  const lit = litCount(cells.length, share);
  const added = share >= EVENT_AT;
  const top = 42;
  const height = 208;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <LibraryBox
        text={added ? copy.addedSig : copy.positionalSig}
        tone={added ? "block" : undefined}
      />
      {cells.map((cell, index) => (
        <SiteBox
          key={cell.service}
          cell={cell}
          index={index}
          top={top}
          tone={index < lit ? "fail" : undefined}
          showSlots={index >= lit}
          note={index < lit ? copy.broken : undefined}
        />
      ))}
      {ended ? (
        <Summary
          text={copy.addSummary(RECORDED.added.positional.broken, RECORDED.ts.added.positional)}
          y={height - 12}
          tone="fail"
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: a Config struct survives the new field, but 0 means "unset" ---------- */

function ConfigScene({ copy, share, ended }: SceneProps) {
  const cells = siteCells("config");
  const lit = litCount(cells.length, share);
  const added = share >= EVENT_AT;
  const top = 42;
  const height = 208;
  const [asked] = RECORDED.retriesAskedZero.config;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <LibraryBox text={copy.configSig} tone={added ? "probe" : undefined} />
      {cells.map((cell, index) => {
        const on = index < lit;
        const zero = zeroRetryOutcome("config", cell.service);
        return (
          <SiteBox
            key={cell.service}
            cell={cell}
            index={index}
            top={top}
            tone={on ? (zero === undefined ? "probe" : "block") : undefined}
            showSlots={!on || zero === undefined}
            note={on && zero !== undefined ? copy.retriesGot(zero) : undefined}
          />
        );
      })}
      {ended ? (
        <Summary
          text={copy.configSummary(RECORDED.added.config.broken, ZERO_RETRY_SITES.length, asked)}
          y={height - 12}
          tone="block"
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: builder steps, checked once in Build ---------- */

function Chain({
  steps,
  y,
  lit,
  last,
  result,
  tone,
}: {
  readonly steps: readonly string[];
  readonly y: number;
  readonly lit: number;
  readonly last: string;
  readonly result: string;
  readonly tone: Tone;
}) {
  const w = 60;
  const gap = 7;
  const all = [...steps, last];
  return (
    <g>
      {all.map((step, index) => {
        const x = 12 + index * (w + gap);
        const on = index < lit;
        const isBuild = index === all.length - 1;
        return (
          <g key={step}>
            {index > 0 ? (
              <Lane
                points={[
                  [x - gap, y + 13],
                  [x, y + 13],
                ]}
                tone={on ? "on" : "idle"}
                weight={1}
                arrow={false}
              />
            ) : null}
            <Box
              x={x}
              y={y}
              w={w}
              h={26}
              role={isBuild ? "gate" : "worker"}
              tone={on && isBuild ? tone : undefined}
            >
              <Label x={x + w / 2} y={y + 13} size={7.5} mono tone={on ? "on" : "idle"}>
                {step}
              </Label>
            </Box>
          </g>
        );
      })}
      {lit > all.length ? (
        <Label x={12} y={y + 40} anchor="start" size={9} mono weight={700} tone={tone}>
          {result}
        </Label>
      ) : null}
    </g>
  );
}

function BuilderChainScene({ copy, share, ended }: SceneProps) {
  const okSteps = ["New(...)", "Retries(0)", "CertFile", "KeyFile"];
  const badSteps = ["New(...)", "CertFile"];
  const lit = litCount(okSteps.length + badSteps.length + 4, share);
  const [zero] = RECORDED.retriesAskedZero.builder;
  const { count, added } = RECORDED;
  const height = 176;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={12} anchor="start" size={9} weight={600} tone="on">
        payments
      </Label>
      <Chain
        steps={okSteps}
        y={22}
        lit={lit}
        last="Build()"
        result={`${copy.chainOk}, ${copy.okResult(zero)}`}
        tone="probe"
      />
      <Label x={12} y={90} anchor="start" size={9} weight={600} tone="on">
        billing
      </Label>
      <Chain
        steps={badSteps}
        y={100}
        lit={Math.max(0, lit - okSteps.length - 2)}
        last="Build()"
        result={`${copy.chainFail}: ${copy.failResult}`}
        tone="fail"
      />
      {ended ? (
        <Summary
          text={copy.builderSummary(
            added.builder.broken,
            count.positional.libLines,
            count.builder.libLines,
          )}
          y={height - 10}
          tone="probe"
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: what building one client costs each way ---------- */

function BenchScene({ copy, share, ended }: SceneProps) {
  const { bench } = RECORDED;
  const max = Math.max(...VARIANTS.map((variant) => bench[variant].ns));
  const full = 150;
  const height = 196;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {VARIANTS.map((variant: Variant, index) => {
        const y = 12 + index * 38;
        const w = barWidth(bench[variant].ns, max, full, share);
        const tone: Tone = variant === "positional" ? "on" : "block";
        return (
          <g key={variant}>
            <Label x={100} y={y + 9} anchor="end" size={8.5} tone="on">
              {copy.variants[variant]}
            </Label>
            <rect
              x={108}
              y={y}
              width={w}
              height={18}
              rx={3}
              fill={toneColor(tone)}
              fillOpacity={0.3}
              stroke={toneColor(tone)}
            />
            {w > 0 ? (
              <Label
                x={108 + w + 6}
                y={y + 9}
                anchor="start"
                size={8.5}
                mono
                weight={700}
                tone="on"
              >
                {copy.ns(bench[variant].ns)}
              </Label>
            ) : null}
            <Label x={108} y={y + 27} anchor="start" size={7.5} mono tone="idle">
              {copy.allocs(bench[variant].allocs, bench[variant].bytes)}
            </Label>
          </g>
        );
      })}
      {ended ? (
        <Summary
          text={copy.benchSummary(bench.funcopts.allocs, extraNs("funcopts"))}
          y={height - 12}
          tone="block"
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 6: an options object, and undefined with and without the flag ---------- */

function TsRow({
  y,
  title,
  lit,
  steps,
}: {
  readonly y: number;
  readonly title: string;
  readonly lit: number;
  readonly steps: readonly { readonly text: string; readonly tone: Tone }[];
}) {
  const w = 106;
  const gap = 5;
  return (
    <g>
      <Label x={12} y={y} anchor="start" size={9} weight={600} mono tone="on">
        {title}
      </Label>
      {steps.map((step, index) => {
        const x = 12 + index * (w + gap);
        const on = index < lit;
        return (
          <g key={step.text}>
            {index > 0 ? (
              <Lane
                points={[
                  [x - gap, y + 26],
                  [x, y + 26],
                ]}
                tone={on ? "on" : "idle"}
                weight={1}
                arrow={false}
              />
            ) : null}
            <Box
              x={x}
              y={y + 13}
              w={w}
              h={26}
              role="worker"
              tone={on && step.tone !== "on" ? step.tone : undefined}
            >
              <Label x={x + w / 2} y={y + 26} size={7.5} mono tone={on ? "on" : "idle"}>
                {step.text}
              </Label>
            </Box>
          </g>
        );
      })}
    </g>
  );
}

function TsOptionsScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(5, share);
  const { ts } = RECORDED;
  const height = 150;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <TsRow
        y={12}
        title={copy.exactOff}
        lit={lit}
        steps={[
          { text: copy.caller, tone: "on" },
          { text: copy.tscOk, tone: "on" },
          { text: copy.runtime(ts.runtimeLoose), tone: "fail" },
        ]}
      />
      <TsRow
        y={70}
        title={copy.exactOn}
        lit={Math.max(0, lit - 3)}
        steps={[
          { text: copy.caller, tone: "on" },
          { text: copy.tscError(ts.exact.code), tone: "probe" },
        ]}
      />
      {lit >= 5 ? (
        <Label x={240} y={109} anchor="start" size={8} tone="probe" weight={600}>
          {copy.stopped}
        </Label>
      ) : null}
      {ended ? <Summary text={copy.tsSummary} y={height - 10} tone="probe" /> : null}
    </Diagram>
  );
}
