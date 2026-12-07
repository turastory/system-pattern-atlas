import { COPY } from "@/entities/pattern/catalog/anti-corruption-layer/copy";
import { RECORDED, total } from "@/entities/pattern/catalog/anti-corruption-layer/recordedRuns";
import {
  changeCells,
  readCells,
  summaryOf,
  type FileCell,
  type SceneId,
} from "@/entities/pattern/catalog/anti-corruption-layer/simulation";
import {
  CHANGE_AT,
  cellTone,
  litCount,
} from "@/entities/pattern/catalog/anti-corruption-layer/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;
const LEGACY_FIELDS = ["ORD_NO", "ORD_ST", "AMT", "CUST_NM", "ORD_DT"] as const;

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene, looping with no controls. */
export function AntiCorruptionLayerScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  switch (scene) {
    case "direct":
      return <ReadsScene copy={copy} share={share} ended={ended} />;
    case "changeDirect":
      return <ChangeScene copy={copy} share={share} ended={ended} variant="direct" />;
    case "changeAcl":
      return <ChangeScene copy={copy} share={share} ended={ended} variant="acl" />;
    case "bug":
      return <BugScene copy={copy} share={share} ended={ended} />;
    case "boundary":
      return <BoundaryScene copy={copy} share={share} ended={ended} />;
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

/** A file of the lab with the run's count once lit. */
function Cell({
  cell,
  x,
  y,
  lit,
  label,
  tone,
  w = 104,
}: {
  readonly cell: FileCell;
  readonly x: number;
  readonly y: number;
  readonly lit: boolean;
  readonly label?: string;
  readonly tone?: Tone;
  readonly w?: number;
}) {
  const shown = tone ?? cellTone(cell, lit);
  const name = cell.file.split("/")[1] ?? cell.file;
  return (
    <Box x={x} y={y} w={w} h={24} role={cell.part === "layer" ? "gate" : "worker"} tone={shown}>
      <Label x={x + 7} y={y + 12} anchor="start" size={8.5} mono tone="on">
        {name}
      </Label>
      {lit && label ? (
        <Label
          x={x + w - 6}
          y={y + 12}
          anchor="end"
          size={8.5}
          mono
          weight={700}
          tone={shown === "probe" ? "probe" : shown === "block" ? "block" : "fail"}
        >
          {label}
        </Label>
      ) : null}
    </Box>
  );
}

const COLS = [12, 124, 236] as const;
/** Where the n-th service file sits: three on the first row, two on the second. */
const slot = (index: number, top: number): [number, number] => [
  COLS[index % 3] ?? 12,
  top + Math.floor(index / 3) * 32,
];

function LegacyBox({ copy, tone, y = 10 }: { copy: Copy; tone?: Tone; y?: number }) {
  return (
    <Box x={66} y={y} w={220} h={30} role="store" tone={tone}>
      <Label x={176} y={y + 15} size={9.5} weight={700} tone="on">
        {copy.legacy}
      </Label>
    </Box>
  );
}

/* ---------- Chapter 1: every file reads the legacy model ---------- */

function ReadsScene({
  copy,
  share,
  ended,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}) {
  const cells = readCells("direct");
  const lit = litCount(cells.length, share);
  const height = 176;
  const reads = total(RECORDED.legacyReads.direct);
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={36} y={10} w={280} h={44} role="store">
        <Label x={176} y={24} size={9.5} weight={700} tone="on">
          {copy.legacy}
        </Label>
        {LEGACY_FIELDS.map((field, index) => (
          <Label key={field} x={72 + index * 52} y={42} size={8} mono tone="idle">
            {field}
          </Label>
        ))}
      </Box>
      {cells.map((cell, index) => {
        const x = 12 + index * 67;
        const on = index < lit;
        const name = cell.file.split("/")[1] ?? cell.file;
        return (
          <g key={cell.file}>
            {on ? (
              <Lane
                points={[
                  [x + 31, 100],
                  [Math.min(Math.max(x + 31, 50), 302), 56],
                ]}
                tone="block"
                weight={1}
                arrow={false}
              />
            ) : null}
            <Box x={x} y={100} w={62} h={24} role="worker" tone={on ? "block" : undefined}>
              <Label x={x + 31} y={112} size={7.5} mono tone="on">
                {name}
              </Label>
            </Box>
            {on ? (
              <Label x={x + 31} y={136} size={8.5} mono weight={700} tone="block">
                {copy.reads(cell.count)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 10} y={height - 12} anchor="end" size={11.5} weight={700} tone="block">
          {copy.readSummary(reads, cells.length)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapters 2 and 3: the same legacy change, two layouts ---------- */

function ChangeScene({
  copy,
  share,
  ended,
  variant,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
  readonly variant: "direct" | "acl";
}) {
  const cells = changeCells("statusRename", variant);
  const lit = litCount(cells.length, share);
  const changed = share >= CHANGE_AT;
  const summary = summaryOf("statusRename", variant);
  const layer = cells.filter((cell) => cell.part === "layer");
  const domain = cells.filter((cell) => cell.part === "domain");
  const domainTop = variant === "acl" ? 132 : 84;
  const height = domainTop + 2 * 32 + 30;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <LegacyBox copy={copy} tone={changed ? "block" : undefined} />
      {changed ? (
        <Label x={176} y={56} size={8.5} mono tone="block" weight={600}>
          {copy.change.statusRename}
        </Label>
      ) : null}
      {layer.length > 0 ? (
        <g>
          <Label x={12} y={78} anchor="start" size={9} weight={600} tone="on">
            {copy.layer}
          </Label>
          {layer.map((cell, index) => (
            <Cell
              key={cell.file}
              cell={cell}
              x={index === 0 ? 124 : 236}
              y={68}
              lit={cells.indexOf(cell) < lit}
              label={copy.count(cell.count)}
            />
          ))}
          <path
            d={`M12 ${domainTop - 18}H${WIDTH - 12}`}
            stroke={WIRE}
            strokeWidth={0.8}
            strokeDasharray="3 3"
          />
        </g>
      ) : null}
      {domain.map((cell, index) => {
        const [x, y] = slot(index, domainTop);
        return (
          <Cell
            key={cell.file}
            cell={cell}
            x={x}
            y={y}
            lit={cells.indexOf(cell) < lit}
            label={cell.count > 0 ? copy.count(cell.count) : undefined}
          />
        );
      })}
      {ended ? (
        <Label
          x={WIDTH - 10}
          y={height - 12}
          anchor="end"
          size={11.5}
          weight={700}
          tone={summary.domain > 0 ? "fail" : "probe"}
        >
          {copy.summary(summary.errors, summary.files, summary.domain)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: one wrong conversion, fixed where it lives ---------- */

const DIRECT_PATHS = ["invoiceLine", "refundCents", "revenueCents"] as const;

function BugScene({
  copy,
  share,
  ended,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}) {
  const { amounts, wrongPerPath, fix } = RECORDED.money;
  const { amount, got, want } = RECORDED.layerTests;
  const shown = litCount(DIRECT_PATHS.length + 1, share / 0.5);
  const fixing = share >= 0.5;
  // After the fix lands, the direct paths turn green one edit at a time; the layer at once.
  const fixedDirect = fixing ? Math.min(fix.direct.edits, Math.floor((share - 0.5) / 0.1) + 1) : 0;
  const height = 214;
  const row = (index: number) => 52 + index * 32;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={91} y={18} size={10} weight={600} tone="on">
        {copy.direct}
      </Label>
      <Label x={261} y={18} size={10} weight={600} tone="on">
        {copy.layer}
      </Label>
      {fixing ? (
        <Label x={176} y={36} size={8.5} mono tone="probe" weight={600}>
          {copy.fixCaption}
        </Label>
      ) : null}
      {DIRECT_PATHS.map((name, index) => {
        const on = index < shown;
        const fixed = index < fixedDirect;
        const tone: Tone | undefined = !on ? undefined : fixed ? "probe" : "fail";
        return (
          <Box key={name} x={12} y={row(index)} w={158} h={24} role="worker" tone={tone}>
            <Label x={19} y={row(index) + 12} anchor="start" size={8.5} mono tone="on">
              {name}
            </Label>
            {on ? (
              <Label
                x={164}
                y={row(index) + 12}
                anchor="end"
                size={8.5}
                mono
                weight={700}
                tone={fixed ? "probe" : "fail"}
              >
                {copy.wrong(fixed ? 0 : wrongPerPath, amounts)}
              </Label>
            ) : null}
          </Box>
        );
      })}
      {(() => {
        const on = shown > DIRECT_PATHS.length - 1;
        const tone: Tone | undefined = !on ? undefined : fixing ? "probe" : "fail";
        return (
          <g>
            <Box x={182} y={row(0)} w={158} h={24} role="gate" tone={tone}>
              <Label x={189} y={row(0) + 12} anchor="start" size={8.5} mono tone="on">
                toOrder
              </Label>
              {on ? (
                <Label
                  x={334}
                  y={row(0) + 12}
                  anchor="end"
                  size={8.5}
                  mono
                  weight={700}
                  tone={fixing ? "probe" : "fail"}
                >
                  {copy.wrong(fixing ? 0 : wrongPerPath, amounts)}
                </Label>
              ) : null}
            </Box>
            <Box x={182} y={row(1)} w={158} h={24} role="client" tone={tone}>
              <Label x={189} y={row(1) + 12} anchor="start" size={8.5} mono tone="on">
                cases.ts
              </Label>
              {on ? (
                <Label
                  x={334}
                  y={row(1) + 12}
                  anchor="end"
                  size={8.5}
                  mono
                  weight={700}
                  tone={fixing ? "probe" : "fail"}
                >
                  {copy.testRow(amount, fixing ? want : got)}
                </Label>
              ) : null}
            </Box>
          </g>
        );
      })()}
      {ended ? (
        <Label x={WIDTH - 10} y={height - 12} anchor="end" size={11.5} weight={700} tone="probe">
          {copy.fixSummary(fix.direct.edits, fix.acl.edits)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: the lint rule that keeps the boundary ---------- */

function BoundaryScene({
  copy,
  share,
  ended,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}) {
  const direct = readCells("direct");
  const acl = readCells("acl");
  const translator = acl.find((cell) => cell.file === "acl/fromLegacy.ts");
  const service = acl.filter((cell) => cell.part === "domain");
  const lit = litCount(direct.length + 1 + service.length, share);
  const height = 248;
  const flag = (cell: FileCell) => cell.part === "domain" && cell.count > 0;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={176} y={16} size={9} mono weight={600} tone="on">
        {copy.eslint}
      </Label>
      <Label x={12} y={38} anchor="start" size={9.5} weight={600} tone="on">
        {copy.direct}
      </Label>
      {direct.map((cell, index) => {
        const [x, y] = slot(index, 48);
        const on = index < lit;
        return (
          <Cell
            key={cell.file}
            cell={cell}
            x={x}
            y={y}
            lit={on}
            tone={on ? (flag(cell) ? "fail" : "probe") : undefined}
          />
        );
      })}
      <path d={`M12 120H${WIDTH - 12}`} stroke={WIRE} strokeWidth={0.8} strokeDasharray="3 3" />
      <Label x={12} y={136} anchor="start" size={9.5} weight={600} tone="on">
        {copy.layer}
      </Label>
      {translator ? (
        <Cell
          cell={translator}
          x={212}
          w={128}
          y={126}
          lit={direct.length < lit}
          tone={direct.length < lit ? "block" : undefined}
          label={copy.exempt}
        />
      ) : null}
      {service.map((cell, index) => {
        const [x, y] = slot(index, 162);
        const on = direct.length + 1 + index < lit;
        return <Cell key={cell.file} cell={cell} x={x} y={y} lit={on} />;
      })}
      {ended ? (
        <Label x={WIDTH - 10} y={height - 10} anchor="end" size={11.5} weight={700} tone="probe">
          {copy.eslintSummary(RECORDED.eslintFlagged.direct, RECORDED.eslintFlagged.acl)}
        </Label>
      ) : null}
    </Diagram>
  );
}
