import { COPY } from "@/entities/pattern/catalog/factory-method/copy";
import { RECORDED, SERVICE_FILES } from "@/entities/pattern/catalog/factory-method/recordedRuns";
import {
  changed,
  factoryCell,
  serviceCells,
  summaryOf,
  type SceneId,
} from "@/entities/pattern/catalog/factory-method/simulation";
import {
  barWidth,
  cellTone,
  CHANGE_AT,
  litCount,
} from "@/entities/pattern/catalog/factory-method/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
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
export function FactoryMethodScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const props = { copy, share: Math.min(time, LOOP_MS) / LOOP_MS, ended: time >= LOOP_MS };
  switch (scene) {
    case "direct":
      return <DirectScene {...props} />;
    case "field":
      return <FieldScene {...props} />;
    case "factory":
      return <FactoryScene {...props} />;
    case "product":
      return <ProductScene {...props} />;
    case "test":
      return <TestScene {...props} />;
    case "bench":
      return <BenchScene {...props} />;
  }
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

/** "services/signup.go" is drawn as "signup" so the longest name fits a narrow cell. */
const shortName = (file: string) => (file.split("/").at(-1) ?? file).replace(/\.go$/, "");

const rowX = (index: number) => 12 + index * 67;

/** A narrow file cell in a row of five, with a line of text under it once lit. */
function Cell({
  label,
  x,
  y,
  w = 62,
  tone,
  below,
  belowTone = "fail",
}: {
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly w?: number;
  readonly tone?: Tone;
  readonly below?: string;
  readonly belowTone?: Tone;
}) {
  return (
    <g>
      <Box x={x} y={y} w={w} h={24} role="worker" tone={tone}>
        <Label x={x + w / 2} y={y + 12} size={7.5} mono tone="on">
          {label}
        </Label>
      </Box>
      {below ? (
        <Label x={x + w / 2} y={y + 36} size={8.5} mono weight={700} tone={belowTone}>
          {below}
        </Label>
      ) : null}
    </g>
  );
}

function RowLabel({ y, children }: { readonly y: number; readonly children: React.ReactNode }) {
  return (
    <Label x={12} y={y} anchor="start" size={9.5} weight={600} tone="on">
      {children}
    </Label>
  );
}

function Outcome({
  y,
  tone,
  children,
}: {
  readonly y: number;
  readonly tone: Tone;
  readonly children: React.ReactNode;
}) {
  return (
    <Label x={WIDTH - 10} y={y} anchor="end" size={11.5} weight={700} tone={tone}>
      {children}
    </Label>
  );
}

/* ---------- Chapter 1: every service file builds the product ---------- */

function DirectScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(SERVICE_FILES.length, share);
  const height = 160;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={116} y={10} w={120} h={30} role="store">
        <Label x={176} y={25} size={9.5} weight={700} tone="on" mono>
          {copy.product}
        </Label>
      </Box>
      <RowLabel y={76}>{copy.services}</RowLabel>
      {SERVICE_FILES.map((file, index) => {
        const on = index < lit;
        const x = rowX(index);
        return (
          <g key={file}>
            {on ? (
              <Lane
                points={[
                  [x + 31, 86],
                  [Math.min(Math.max(x + 31, 130), 222), 40],
                ]}
                tone="block"
                weight={1}
                arrow={false}
              />
            ) : null}
            <Cell label={shortName(file)} x={x} y={86} tone={on ? "block" : undefined} />
          </g>
        );
      })}
      {ended ? (
        <Outcome y={height - 14} tone="block">
          {copy.sites(RECORDED.count.directBefore.sites, RECORDED.count.directBefore.files)}
        </Outcome>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: a required field, every site, and one site missed ---------- */

function FieldScene({ copy, share, ended }: SceneProps) {
  const cells = serviceCells("direct", "field");
  const lit = litCount(cells.length, share);
  const summary = summaryOf("direct", "field");
  const missed = "services/invoice.go";
  const height = 206;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {share >= CHANGE_AT ? (
        <Label x={176} y={14} size={9} mono weight={600} tone="block">
          {copy.addTimeout}
        </Label>
      ) : null}
      <RowLabel y={38}>{copy.allUpdated}</RowLabel>
      {cells.map((cell, index) => (
        <Cell
          key={cell.file}
          label={shortName(cell.file)}
          x={rowX(index)}
          y={46}
          tone={cellTone(cell, index < lit)}
          below={index < lit ? copy.diff(cell.added, cell.removed) : undefined}
        />
      ))}
      <RowLabel y={106}>{copy.oneMissed}</RowLabel>
      {cells.map((cell, index) => {
        const on = index < lit;
        const isMissed = cell.file === missed;
        return (
          <Cell
            key={cell.file}
            label={shortName(cell.file)}
            x={rowX(index)}
            y={114}
            tone={on ? (isMissed ? "fail" : "probe") : undefined}
            below={on && isMissed ? copy.zeroTimeout : undefined}
          />
        );
      })}
      {ended ? (
        <>
          <Outcome y={height - 30} tone="block">
            {copy.summary(summary.codeFiles, summary.services)}
          </Outcome>
          <Outcome y={height - 10} tone="fail">
            {copy.missedSummary(RECORDED.missed.failingTests[0] ?? "")}
          </Outcome>
        </>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: the same field behind a factory method ---------- */

function FactoryScene({ copy, share, ended }: SceneProps) {
  const cells = serviceCells("factory", "field");
  const factory = factoryCell("field");
  const lit = litCount(cells.length + 1, share);
  const factoryLit = lit > cells.length;
  const summary = summaryOf("factory", "field");
  const height = 196;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <RowLabel y={18}>{copy.services}</RowLabel>
      {cells.map((cell, index) => (
        <Cell
          key={cell.file}
          label={shortName(cell.file)}
          x={rowX(index)}
          y={28}
          tone={cellTone(cell, index < lit)}
        />
      ))}
      <Lane
        points={[
          [176, 54],
          [176, 72],
        ]}
        tone="idle"
        weight={1}
      />
      <Box x={106} y={72} w={140} h={26} role="gate" tone={factoryLit ? "fail" : undefined}>
        <Label x={176} y={85} size={9} weight={700} tone="on" mono>
          {copy.factory}
        </Label>
      </Box>
      {factoryLit && changed(factory) ? (
        <Label x={254} y={85} anchor="start" size={8.5} mono weight={700} tone="fail">
          {copy.diff(factory.added, factory.removed)}
        </Label>
      ) : null}
      <Lane
        points={[
          [176, 100],
          [176, 120],
        ]}
        tone="idle"
        weight={1}
      />
      <Box x={116} y={120} w={120} h={28} role="store">
        <Label x={176} y={134} size={9.5} weight={700} tone="on" mono>
          {copy.product}
        </Label>
      </Box>
      {ended ? (
        <Outcome y={height - 12} tone="probe">
          {copy.summary(summary.codeFiles, summary.services)}
        </Outcome>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: a new product type, both ways ---------- */

function ProductScene({ copy, share, ended }: SceneProps) {
  const direct = serviceCells("direct", "product");
  const factory = serviceCells("factory", "product");
  const factoryFile = factoryCell("product");
  const lit = litCount(direct.length + 1, share);
  const factoryLit = lit > factory.length;
  const height = 214;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {share >= CHANGE_AT ? (
        <Label x={176} y={14} size={9} mono weight={600} tone="block">
          {copy.addProduct}
        </Label>
      ) : null}
      <RowLabel y={36}>{copy.direct}</RowLabel>
      {direct.map((cell, index) => (
        <Cell
          key={cell.file}
          label={shortName(cell.file)}
          x={rowX(index)}
          y={44}
          tone={cellTone(cell, index < lit)}
          below={index < lit ? copy.diff(cell.added, cell.removed) : undefined}
        />
      ))}
      <path d={`M12 94H${WIDTH - 12}`} stroke={WIRE} strokeWidth={0.8} strokeDasharray="3 3" />
      <RowLabel y={110}>{copy.viaFactory}</RowLabel>
      {factory.map((cell, index) => (
        <Cell
          key={cell.file}
          label={shortName(cell.file)}
          x={rowX(index)}
          y={118}
          tone={cellTone(cell, index < lit)}
        />
      ))}
      <Lane
        points={[
          [176, 144],
          [176, 156],
        ]}
        tone="idle"
        weight={1}
      />
      <Box x={106} y={156} w={140} h={24} role="gate" tone={factoryLit ? "fail" : undefined}>
        <Label x={176} y={168} size={9} weight={700} tone="on" mono>
          {copy.factory}
        </Label>
      </Box>
      {factoryLit ? (
        <Label x={254} y={168} anchor="start" size={8.5} mono weight={700} tone="fail">
          {copy.diff(factoryFile.added, factoryFile.removed)}
        </Label>
      ) : null}
      {ended ? (
        <Outcome y={height - 10} tone="probe">
          {copy.productSummary(
            summaryOf("direct", "product").services,
            summaryOf("factory", "product").services,
          )}
        </Outcome>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: which tests need a real listener ---------- */

const DIRECT_TESTS = ["Welcome", "Reset", "Invoice", "Digest", "Alert"] as const;
const FACTORY_TESTS = [...DIRECT_TESTS, "New"] as const;
const testX = (index: number) => 12 + index * 56;

function TestScene({ copy, share, ended }: SceneProps) {
  const { directBefore, factoryBefore } = RECORDED.count;
  const lit = litCount(DIRECT_TESTS.length + FACTORY_TESTS.length, share);
  const height = 168;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <RowLabel y={18}>{`${copy.direct}: ${copy.listener}`}</RowLabel>
      {DIRECT_TESTS.map((name, index) => (
        <Cell
          key={name}
          label={name}
          x={testX(index)}
          y={26}
          w={50}
          tone={index < lit ? "block" : undefined}
        />
      ))}
      <path d={`M12 70H${WIDTH - 12}`} stroke={WIRE} strokeWidth={0.8} strokeDasharray="3 3" />
      <RowLabel y={88}>{`${copy.viaFactory}: ${copy.fake}`}</RowLabel>
      {FACTORY_TESTS.map((name, index) => (
        <Cell
          key={name}
          label={name}
          x={testX(index)}
          y={96}
          w={50}
          tone={DIRECT_TESTS.length + index < lit ? "probe" : undefined}
        />
      ))}
      {ended ? (
        <Outcome y={height - 12} tone="probe">
          {copy.testSummary(
            directBefore.listenerTests,
            directBefore.tests,
            factoryBefore.listenerTests,
            factoryBefore.tests,
          )}
        </Outcome>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 6: what the factory call costs ---------- */

function BenchScene({ copy, share, ended }: SceneProps) {
  const { bench } = RECORDED;
  const rows = [
    { label: copy.literal, value: bench.literal, tone: "on" as Tone },
    { label: copy.factoryCall, value: bench.factoryCall, tone: "probe" as Tone },
    { label: copy.factoryField, value: bench.factoryField, tone: "block" as Tone },
  ];
  const max = Math.max(...rows.map((row) => row.value.ns));
  const full = 160;
  const height = 180;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {rows.map((row, index) => {
        const y = 16 + index * 44;
        const w = barWidth(row.value.ns, max, full, share);
        return (
          <g key={row.label}>
            <Label x={98} y={y + 8} anchor="end" size={8.5} tone="on">
              {row.label}
            </Label>
            <rect
              x={106}
              y={y}
              width={w}
              height={16}
              rx={3}
              fill={toneColor(row.tone)}
              fillOpacity={0.3}
              stroke={toneColor(row.tone)}
            />
            {w > 0 ? (
              <>
                <Label
                  x={106 + w + 6}
                  y={y + 8}
                  anchor="start"
                  size={8.5}
                  mono
                  weight={700}
                  tone="on"
                >
                  {copy.ns(row.value.ns)}
                </Label>
                <Label x={106} y={y + 27} anchor="start" size={8} mono tone="idle">
                  {copy.allocs(row.value.allocs, row.value.bytes)}
                </Label>
              </>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <Outcome y={height - 12} tone="block">
          {copy.benchSummary(bench.factoryField.allocs, bench.factoryField.bytes)}
        </Outcome>
      ) : null}
    </Diagram>
  );
}
