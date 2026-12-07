import { COPY } from "@/entities/pattern/catalog/abstract-factory/copy";
import {
  PROBE_CONFIGS,
  RECORDED,
  type FileDiff,
  type MixRun,
} from "@/entities/pattern/catalog/abstract-factory/recordedRuns";
import {
  jobFailed,
  orderedDiffs,
  summaryOf,
  type SceneId,
} from "@/entities/pattern/catalog/abstract-factory/simulation";
import { fileTone, jobTone, litCount } from "@/entities/pattern/catalog/abstract-factory/stage";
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
export function AbstractFactoryScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const props = { copy, share: Math.min(time, LOOP_MS) / LOOP_MS, ended: time >= LOOP_MS };
  switch (scene) {
    case "combos":
      return <CombosScene {...props} />;
    case "mixrun":
      return <MixrunScene {...props} />;
    case "factory":
      return <FactoryScene {...props} />;
    case "family":
      return <FamilyScene {...props} />;
    case "kind":
      return <KindScene {...props} />;
    case "schema":
      return <SchemaScene {...props} />;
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

/** A row of 20 job dots with the ok count at the right end. */
function JobRow({
  copy,
  run,
  label,
  y,
  lit,
}: {
  readonly copy: Copy;
  readonly run: MixRun;
  readonly label: string;
  readonly y: number;
  readonly lit: number;
}) {
  const all = RECORDED.uploads;
  return (
    <g>
      <Label x={12} y={y} anchor="start" size={8.5} mono tone="on">
        {label}
      </Label>
      {Array.from({ length: all }, (_, index) => {
        const tone = jobTone(jobFailed(run, index), index < lit);
        return (
          <circle
            key={index}
            cx={116 + index * 9.5}
            cy={y}
            r={3.5}
            fill={tone ? toneColor(tone) : ROLE_FILL.worker}
            fillOpacity={tone ? 0.6 : 1}
            stroke={tone ? toneColor(tone) : INK}
            strokeWidth={0.7}
          />
        );
      })}
      {lit >= all ? (
        <Label
          x={WIDTH - 12}
          y={y}
          anchor="end"
          size={8.5}
          mono
          weight={700}
          tone={run.failed > 0 ? "fail" : "probe"}
        >
          {copy.done(run.ok, all)}
        </Label>
      ) : null}
    </g>
  );
}

/* ---------- Chapter 1: a setting per product, and the combinations it allows ---------- */

function CombosScene({ copy, share, ended }: SceneProps) {
  const kinds = ["cloud", "local"] as const;
  const lit = litCount(4, share);
  const colX = (index: number) => 130 + index * 104;
  const rowY = (index: number) => 40 + index * 44;
  const height = 162;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={230} y={12} size={9} mono weight={600} tone="on">
        {copy.queue}
      </Label>
      <Label x={40} y={84} size={9} mono weight={600} tone="on">
        {copy.blob}
      </Label>
      {kinds.map((kind, index) => (
        <g key={kind}>
          <Label x={colX(index) + 48} y={30} size={8.5} mono tone="on">
            {kind}
          </Label>
          <Label x={120} y={rowY(index) + 17} anchor="end" size={8.5} mono tone="on">
            {kind}
          </Label>
        </g>
      ))}
      {kinds.map((blob, row) =>
        kinds.map((queue, col) => {
          const on = row * 2 + col < lit;
          const same = blob === queue;
          return (
            <Box
              key={`${blob}-${queue}`}
              x={colX(col)}
              y={rowY(row)}
              w={96}
              h={34}
              role="worker"
              tone={on ? (same ? "probe" : "block") : undefined}
            >
              {on ? (
                <Label x={colX(col) + 48} y={rowY(row) + 17} size={8.5} weight={600} tone="on">
                  {same ? copy.oneFamily : copy.mixed}
                </Label>
              ) : null}
            </Box>
          );
        }),
      )}
      {ended ? (
        <Outcome y={height - 12} tone="block">
          {copy.combos(
            RECORDED.choices.perproductBefore.combos,
            RECORDED.choices.perproductBefore.mixed,
          )}
        </Outcome>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: the mixed config that loses jobs ---------- */

function MixrunScene({ copy, share, ended }: SceneProps) {
  const runs = RECORDED.mixrun.perproduct;
  const lit = litCount(RECORDED.uploads, share);
  const failed = runs.find((run) => run.failed > 0);
  const height = 156;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={8.5} mono weight={600} tone="idle">
        {copy.pairHeader}
      </Label>
      {runs.map((run, index) => (
        <JobRow
          key={run.config}
          copy={copy}
          run={run}
          label={copy.pair(run.blob, run.queue)}
          y={36 + index * 24}
          lit={lit}
        />
      ))}
      {ended && failed ? (
        <Outcome y={height - 12} tone="fail">
          {copy.mixSummary(failed.failed, RECORDED.uploads)}
        </Outcome>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: one factory builds both products ---------- */

function FactoryScene({ copy, share, ended }: SceneProps) {
  const runs = RECORDED.mixrun.factory;
  const lit = litCount(RECORDED.uploads, share);
  const height = 182;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={116} y={8} w={120} h={24} role="gate">
        <Label x={176} y={20} size={9} mono weight={700} tone="on">
          {copy.factory}
        </Label>
      </Box>
      <Lane
        points={[
          [150, 32],
          [115, 54],
        ]}
        tone="idle"
        weight={1}
      />
      <Lane
        points={[
          [202, 32],
          [237, 54],
        ]}
        tone="idle"
        weight={1}
      />
      <Box x={60} y={54} w={110} h={24} role="store">
        <Label x={115} y={66} size={8.5} mono tone="on">
          {copy.blobOp}
        </Label>
      </Box>
      <Box x={182} y={54} w={110} h={24} role="queue">
        <Label x={237} y={66} size={8.5} mono tone="on">
          {copy.queueOp}
        </Label>
      </Box>
      <path d={`M12 94H${WIDTH - 12}`} stroke={WIRE} strokeWidth={0.8} strokeDasharray="3 3" />
      {runs.map((run, index) => (
        <JobRow
          key={run.config}
          copy={copy}
          run={run}
          label={copy.family(run.blob)}
          y={114 + index * 24}
          lit={lit}
        />
      ))}
      {ended ? (
        <Outcome y={height - 10} tone="probe">
          {copy.factorySummary(
            runs.length,
            runs.reduce((sum, run) => sum + run.failed, 0),
          )}
        </Outcome>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: adding a family ---------- */

/** "infra/memory/blob.go" is drawn as "memory/blob", "setup/setup.go" as "setup". */
const fileLabel = (file: string) => {
  const parts = file.replace(/\.go$/, "").split("/");
  const name = parts.at(-1) ?? file;
  const dir = parts.at(-2);
  return dir && dir !== name && dir !== "setup" ? `${dir}/${name}` : name;
};

function FileRow({
  copy,
  diffs,
  y,
  litFrom,
  lit,
}: {
  readonly copy: Copy;
  readonly diffs: readonly FileDiff[];
  readonly y: number;
  readonly litFrom: number;
  readonly lit: number;
}) {
  return (
    <g>
      {diffs.map((diff, index) => {
        const on = litFrom + index < lit;
        const x = 12 + index * 84;
        const tone = fileTone(diff, on);
        return (
          <g key={diff.file}>
            <Box x={x} y={y} w={78} h={24} role="worker" tone={tone}>
              <Label x={x + 39} y={y + 12} size={7.5} mono tone="on">
                {fileLabel(diff.file)}
              </Label>
            </Box>
            {on ? (
              <Label x={x + 39} y={y + 36} size={8.5} mono weight={700} tone={tone ?? "on"}>
                {copy.diff(diff.added, diff.removed)}
              </Label>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

function FamilyScene({ copy, share, ended }: SceneProps) {
  const perproduct = orderedDiffs("perproduct", "family");
  const factory = orderedDiffs("factory", "family");
  const lit = litCount(perproduct.length + factory.length, share);
  const { choices } = RECORDED;
  const height = 192;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <RowLabel y={18}>{copy.perproduct}</RowLabel>
      <FileRow copy={copy} diffs={perproduct} y={26} litFrom={0} lit={lit} />
      <RowLabel y={86}>{copy.viaFactory}</RowLabel>
      <FileRow copy={copy} diffs={factory} y={94} litFrom={perproduct.length} lit={lit} />
      {ended ? (
        <>
          <Outcome y={height - 30} tone="block">
            {copy.modifiedSummary(
              summaryOf("perproduct", "family").modified,
              summaryOf("factory", "family").modified,
            )}
          </Outcome>
          <Outcome y={height - 10} tone="probe">
            {copy.combosSummary(choices.perproductFamily.combos, choices.factoryFamily.combos)}
          </Outcome>
        </>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: adding a product kind ---------- */

function Squares({
  diffs,
  y,
  litFrom,
  lit,
}: {
  readonly diffs: readonly FileDiff[];
  readonly y: number;
  readonly litFrom: number;
  readonly lit: number;
}) {
  return (
    <g>
      {diffs.map((diff, index) => {
        const tone = fileTone(diff, litFrom + index < lit);
        return (
          <rect
            key={diff.file}
            x={12 + index * 26}
            y={y}
            width={20}
            height={20}
            rx={3}
            fill={tone ? toneColor(tone) : ROLE_FILL.worker}
            fillOpacity={tone ? 0.3 : 1}
            stroke={tone ? toneColor(tone) : INK}
            strokeWidth={tone === "fail" ? 1.6 : 0.8}
          />
        );
      })}
    </g>
  );
}

function KindScene({ copy, share, ended }: SceneProps) {
  const perproduct = orderedDiffs("perproduct", "kind");
  const factory = orderedDiffs("factory", "kind");
  const lit = litCount(perproduct.length + factory.length, share);
  const legend = [
    { tone: "fail" as Tone, label: copy.legendFactory },
    { tone: "block" as Tone, label: copy.legendModified },
    { tone: "probe" as Tone, label: copy.legendCreated },
  ];
  const height = 184;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <RowLabel y={18}>{copy.perproduct}</RowLabel>
      <Squares diffs={perproduct} y={26} litFrom={0} lit={lit} />
      <RowLabel y={68}>{copy.viaFactory}</RowLabel>
      <Squares diffs={factory} y={76} litFrom={perproduct.length} lit={lit} />
      {legend.map((item, index) => (
        <g key={item.label}>
          <rect
            x={12 + index * 112}
            y={110}
            width={10}
            height={10}
            rx={2}
            fill={toneColor(item.tone)}
            fillOpacity={0.3}
            stroke={toneColor(item.tone)}
          />
          <Label x={26 + index * 112} y={115} anchor="start" size={8} tone="on">
            {item.label}
          </Label>
        </g>
      ))}
      {ended ? (
        <>
          <Outcome y={height - 30} tone="fail">
            {copy.factoriesSummary(
              summaryOf("perproduct", "kind").factories,
              summaryOf("factory", "kind").factories,
            )}
          </Outcome>
          <Outcome y={height - 10} tone="block">
            {copy.probeSummary}
          </Outcome>
        </>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 6: the config schema keeps one family ---------- */

function SchemaScene({ copy, share, ended }: SceneProps) {
  const rows = [
    {
      label: copy.familyConfigs,
      cells: RECORDED.mixrun.factory.map((run) => ({ name: run.blob, valid: true })),
    },
    {
      label: copy.perproductConfigs,
      cells: RECORDED.mixrun.perproduct.map((run) => ({
        name: `${run.blob}/${run.queue}`,
        valid: false,
      })),
    },
    {
      label: copy.probeConfigs,
      cells: PROBE_CONFIGS.map((probe) => ({
        name: probe.name.replace(/^family-/, ""),
        valid: probe.valid,
      })),
    },
  ];
  const total = rows.reduce((sum, row) => sum + row.cells.length, 0);
  const lit = litCount(total, share);
  const height = 186;
  let order = 0;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {rows.map((row, r) => {
        const y = 26 + r * 50;
        return (
          <g key={row.label}>
            <RowLabel y={y - 8}>{row.label}</RowLabel>
            {row.cells.map((cell, index) => {
              const on = order++ < lit;
              const x = 12 + index * 82;
              return (
                <Box
                  key={cell.name}
                  x={x}
                  y={y}
                  w={76}
                  h={24}
                  role="worker"
                  tone={on ? (cell.valid ? "probe" : "fail") : undefined}
                >
                  <Label x={x + 38} y={y + 12} size={7.5} mono tone="on">
                    {cell.name}
                  </Label>
                </Box>
              );
            })}
          </g>
        );
      })}
      {ended ? (
        <Outcome y={height - 10} tone="probe">
          {copy.schemaSummary(RECORDED.schema.factory.valid, RECORDED.schema.perproduct.invalid)}
        </Outcome>
      ) : null}
    </Diagram>
  );
}
