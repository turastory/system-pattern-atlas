import { COPY } from "@/entities/pattern/catalog/property-based-testing/copy";
import { RECORDED } from "@/entities/pattern/catalog/property-based-testing/recordedRuns";
import {
  seedFailed,
  shownLength,
  sweptBy,
  type Generator,
  type SceneId,
} from "@/entities/pattern/catalog/property-based-testing/simulation";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, toneColor, type Tone } from "@/shared/sim/palette";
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
export function PropertyBasedTestingScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "examples":
      return <ExamplesScene {...props} />;
    case "plain":
      return <PlainScene {...props} />;
    case "runs":
      return <RunsScene {...props} />;
    case "shrink":
      return <ShrinkScene {...props} />;
    case "seed":
      return <SeedScene {...props} />;
  }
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
    <Label x={WIDTH - 10} y={y} anchor="end" size={10} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

/* ---------- Chapter 1: ten example tests pass on the buggy code ---------- */

const EXAMPLES = [
  'encode("aaab")',
  '""',
  '"a"',
  '"abc"',
  '"aabbbcccc"',
  '"zzzzzzzzz"',
  "split(100, 4)",
  "split(90, 3)",
  "split(0, 5)",
  "split(7, 1)",
] as const;

function ExamplesScene({ copy, share, ended }: SceneProps) {
  const height = 160;
  const shown = Math.min(EXAMPLES.length, Math.floor(share * 1.4 * EXAMPLES.length));
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={10} y={14} anchor="start" size={9} tone="idle">
        {copy.examples}
      </Label>
      {EXAMPLES.slice(0, shown).map((name, i) => {
        const column = i < 5 ? 0 : 1;
        const x = 10 + column * 172;
        const y = 36 + (i % 5) * 20;
        return (
          <g key={name}>
            <rect
              x={x}
              y={y - 6}
              width={12}
              height={12}
              rx={2}
              fill={toneColor("probe")}
              fillOpacity={0.3}
              stroke={toneColor("probe")}
            />
            <Label x={x + 18} y={y} anchor="start" size={8.5} mono tone="on">
              {name}
            </Label>
          </g>
        );
      })}
      {ended ? (
        <Summary
          y={height - 16}
          tone="on"
          text={`${copy.examples} ${copy.passed(RECORDED.examples.pass, RECORDED.examples.tests)}`}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- A 10 x 10 grid of seeds, red where the seed found the bug ---------- */

function SeedGrid({
  x,
  y,
  generator,
  share,
  label,
}: {
  readonly x: number;
  readonly y: number;
  readonly generator: Generator;
  readonly share: number;
  readonly label: string;
}) {
  const { swept } = sweptBy(generator, share);
  return (
    <g>
      <Label x={x} y={y - 10} anchor="start" size={8.5} mono tone="on">
        {label}
      </Label>
      {Array.from({ length: 100 }, (_, i) => {
        const seed = i + 1;
        const done = seed <= swept;
        const failed = done && seedFailed(generator, seed);
        return (
          <circle
            key={seed}
            cx={x + 5 + (i % 10) * 13}
            cy={y + 5 + Math.floor(i / 10) * 13}
            r={4.5}
            fill={failed ? toneColor("fail") : done ? toneColor("probe") : "none"}
            fillOpacity={failed ? 1 : 0.35}
            stroke={failed ? toneColor("fail") : done ? toneColor("probe") : GRID}
          />
        );
      })}
    </g>
  );
}

/* ---------- Chapter 2: the roundtrip property with plain generated strings ---------- */

function PlainScene({ copy, share, ended }: SceneProps) {
  const height = 214;
  const sweep = Math.min(1, share / 0.9);
  const left = sweptBy("plain", sweep);
  const right = sweptBy("medium", sweep);
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={WIDTH / 2} y={12} size={9} mono tone="on">
        {copy.property}
      </Label>
      <SeedGrid x={10} y={40} generator="plain" share={sweep} label={copy.generator.plain} />
      <SeedGrid x={186} y={40} generator="medium" share={sweep} label={copy.generator.medium} />
      <Label x={10} y={183} anchor="start" size={8.5} tone={left.failed ? "fail" : "on"}>
        {copy.seedsFailed(left.failed, left.swept)}
      </Label>
      <Label x={186} y={183} anchor="start" size={8.5} tone={right.failed ? "fail" : "on"}>
        {copy.seedsFailed(right.failed, right.swept)}
      </Label>
      {ended ? (
        <Label x={10} y={203} anchor="start" size={8} tone="idle">
          {copy.seedAxis}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: a generator built from runs ---------- */

function RunsScene({ copy, share, ended }: SceneProps) {
  const height = 214;
  const sweep = Math.min(1, share / 0.9);
  const { failed, swept } = sweptBy("runs", sweep);
  const { runs } = RECORDED.roundtrip;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={WIDTH / 2} y={12} size={9} mono tone="on">
        {copy.property}
      </Label>
      <SeedGrid x={10} y={40} generator="runs" share={sweep} label={copy.generator.runs} />
      <Label x={10} y={183} anchor="start" size={8.5} tone={failed ? "fail" : "on"}>
        {copy.seedsFailed(failed, swept)}
      </Label>
      {share > 0.4 ? (
        <g>
          <Label x={170} y={60} anchor="start" size={8.5} tone="on">
            {copy.runsToFail(runs.runsToFailMedian)}
          </Label>
          <Label x={170} y={80} anchor="start" size={8.5} tone="idle">
            {copy.raw(runs.rawLenMedian)}
          </Label>
        </g>
      ) : null}
      {ended ? (
        <Label x={10} y={203} anchor="start" size={8.5} tone="on">
          {copy.quickLine(RECORDED.quick.plain.failedSeeds, RECORDED.quick.runs.failedSeeds)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: shrinking the counterexample ---------- */

const BAR_W = WIDTH - 20;

function ShrinkScene({ copy, share, ended }: SceneProps) {
  const height = 170;
  const { runs } = RECORDED.roundtrip;
  const length = shownLength(share);
  const done = length === runs.firstShrunk.length;
  const width = (length / runs.firstRaw.length) * BAR_W;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={10} y={12} anchor="start" size={8.5} tone="idle">
        {copy.raw(runs.firstRaw.length)}
      </Label>
      <rect x={10} y={22} width={BAR_W} height={16} rx={2} fill="none" stroke={GRID} />
      <rect
        x={10}
        y={22}
        width={width}
        height={16}
        rx={2}
        fill={toneColor("fail")}
        fillOpacity={0.2}
        stroke={toneColor("fail")}
      />
      {done ? (
        <Label x={10 + width + 6} y={30} anchor="start" size={9} mono weight={700} tone="fail">
          {`"${runs.firstShrunk}"`}
        </Label>
      ) : null}
      {done ? (
        <Label x={WIDTH - 10} y={52} anchor="end" size={8.5} tone="on">
          {copy.shrunk(runs.firstShrinks)}
        </Label>
      ) : null}
      {share > 0.75 ? (
        <g>
          <Label x={10} y={84} anchor="start" size={8.5} tone="block">
            {copy.quickNoShrink(RECORDED.quick.runs.lenMedian)}
          </Label>
          <Label x={10} y={102} anchor="start" size={8.5} tone="on">
            {copy.rapidShrink(RECORDED.rapidRuns.failedSeeds, RECORDED.rapidRuns.seeds)}
          </Label>
          <Label x={10} y={120} anchor="start" size={8.5} tone="block">
            {copy.splitShrink(RECORDED.split.shrunkToOneInTwo, RECORDED.split.failedSeeds)}
          </Label>
        </g>
      ) : null}
      {ended ? <Summary y={height - 14} tone="fail" text={`decode("10a") = ""`} /> : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: pin the seed, replay, keep the counterexample ---------- */

function SeedScene({ copy, share, ended }: SceneProps) {
  const height = 176;
  const { unpinned, replay } = RECORDED;
  const shown = Math.min(unpinned.runs, Math.floor(share * 2.5 * unpinned.runs));
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={10} y={12} anchor="start" size={8.5} tone="idle">
        {copy.unpinned}
      </Label>
      {Array.from({ length: shown }, (_, i) => (
        <g key={i}>
          <rect
            x={10 + i * 46}
            y={22}
            width={40}
            height={20}
            rx={3}
            fill={ROLE_FILL.worker}
            stroke={INK}
          />
          <Label x={30 + i * 46} y={32} size={8.5} mono tone="on">
            {`#${i + 1}`}
          </Label>
        </g>
      ))}
      {shown === unpinned.runs ? (
        <Label x={250} y={32} anchor="start" size={8.5} tone="block">
          {copy.differentSeeds(unpinned.distinctSeeds)}
        </Label>
      ) : null}
      {share > 0.45 ? (
        <g>
          <Label x={10} y={70} anchor="start" size={8.5} tone="idle">
            {copy.replay}
          </Label>
          <rect
            x={10}
            y={80}
            width={WIDTH - 20}
            height={22}
            rx={3}
            fill={ROLE_FILL.store}
            stroke={INK}
          />
          <Label x={18} y={91} anchor="start" size={8.5} mono tone="on">
            {`seed: ${replay.seed}, path: "${replay.path}"`}
          </Label>
        </g>
      ) : null}
      {share > 0.7 ? (
        <Label x={10} y={122} anchor="start" size={8.5} mono tone="fail">
          {`${copy.replayResult(replay.numRuns)}: "${replay.counterexample}"`}
        </Label>
      ) : null}
      {ended ? <Summary y={height - 14} tone="on" text={copy.pin} /> : null}
    </Diagram>
  );
}
