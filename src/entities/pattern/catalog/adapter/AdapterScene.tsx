import { COPY } from "@/entities/pattern/catalog/adapter/copy";
import { CHECKOUT_FILES, RECORDED } from "@/entities/pattern/catalog/adapter/recordedRuns";
import {
  changed,
  overheadNs,
  summaryOf,
  swapCells,
  type SceneId,
  type SwapCell,
} from "@/entities/pattern/catalog/adapter/simulation";
import { barWidth, cellTone, litCount, SWAP_AT } from "@/entities/pattern/catalog/adapter/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene, looping with no controls. */
export function AdapterScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  switch (scene) {
    case "direct":
      return <ImportScene copy={copy} share={share} ended={ended} />;
    case "swapDirect":
      return <SwapDirectScene copy={copy} share={share} ended={ended} />;
    case "adapter":
      return <SwapAdaptedScene copy={copy} share={share} ended={ended} />;
    case "bench":
      return <BenchScene copy={copy} share={share} ended={ended} />;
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

const fileName = (file: string) => file.split("/")[1] ?? file;
/** The narrow cells show the file name without ".go" so the longest one fits. */
const shortName = (file: string) => fileName(file).replace(/\.go$/, "");

/** A narrow file cell in a row of five, with a line of text under it once lit. */
function SmallCell({
  file,
  x,
  y,
  tone,
  below,
  belowTone,
}: {
  readonly file: string;
  readonly x: number;
  readonly y: number;
  readonly tone?: Tone;
  readonly below?: string;
  readonly belowTone?: Tone;
}) {
  return (
    <g>
      <Box x={x} y={y} w={62} h={24} role="worker" tone={tone}>
        <Label x={x + 31} y={y + 12} size={7.5} mono tone="on">
          {shortName(file)}
        </Label>
      </Box>
      {below ? (
        <Label x={x + 31} y={y + 36} size={8.5} mono weight={700} tone={belowTone ?? "fail"}>
          {below}
        </Label>
      ) : null}
    </g>
  );
}

const rowX = (index: number) => 12 + index * 67;

function SdkBox({ copy, swapped, y = 10 }: { copy: Copy; swapped: boolean; y?: number }) {
  return (
    <Box x={116} y={y} w={120} h={30} role="store" tone={swapped ? "block" : undefined}>
      <Label x={176} y={y + 15} size={9.5} weight={700} tone="on">
        {swapped ? copy.sdkAfter : copy.sdkBefore}
      </Label>
    </Box>
  );
}

/* ---------- Chapter 1: every checkout file imports the SDK ---------- */

function ImportScene({
  copy,
  share,
  ended,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}) {
  const files = CHECKOUT_FILES;
  const lit = litCount(files.length, share);
  const height = 160;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <SdkBox copy={copy} swapped={false} />
      <Label x={12} y={126} anchor="start" size={9.5} weight={600} tone="on">
        {copy.checkout}
      </Label>
      {files.map((file, index) => {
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
            <SmallCell file={file} x={x} y={86} tone={on ? "block" : undefined} />
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 10} y={height - 14} anchor="end" size={11.5} weight={700} tone="block">
          {copy.importers(RECORDED.sdkUse.direct.before.files)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: swapping the SDK rewrites checkout ---------- */

function SwapDirectScene({
  copy,
  share,
  ended,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}) {
  const cells = swapCells("direct");
  const lit = litCount(cells.length, share);
  const swapped = share >= SWAP_AT;
  const summary = summaryOf("direct");
  const height = 168;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <SdkBox copy={copy} swapped={swapped} />
      {swapped ? (
        <Label x={176} y={54} size={8.5} mono tone="block" weight={600}>
          {copy.swap}
        </Label>
      ) : null}
      <Label x={12} y={76} anchor="start" size={9.5} weight={600} tone="on">
        {copy.checkout}
      </Label>
      {cells.map((cell, index) => {
        const on = index < lit;
        return (
          <SmallCell
            key={cell.file}
            file={cell.file}
            x={rowX(index)}
            y={86}
            tone={cellTone(cell, on)}
            below={on ? copy.diff(cell.added, cell.removed) : undefined}
          />
        );
      })}
      {ended ? (
        <Label x={WIDTH - 10} y={height - 12} anchor="end" size={11.5} weight={700} tone="fail">
          {copy.summary(summary.files, summary.checkout, summary.added, summary.removed)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: the same swap behind an adapter ---------- */

function SwapAdaptedScene({
  copy,
  share,
  ended,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}) {
  const cells = swapCells("adapted");
  const lit = litCount(cells.length, share);
  const swapped = share >= SWAP_AT;
  const summary = summaryOf("adapted");
  const checkout = cells.filter((cell) => cell.part === "checkout");
  const payments = cells.filter((cell) => cell.part === "payments");
  const height = 262;
  const index = (cell: SwapCell) => cells.indexOf(cell);
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={18} anchor="start" size={9.5} weight={600} tone="on">
        {copy.checkout}
      </Label>
      {checkout.map((cell, i) => {
        const on = index(cell) < lit;
        return (
          <SmallCell
            key={cell.file}
            file={cell.file}
            x={rowX(i)}
            y={28}
            tone={cellTone(cell, on)}
          />
        );
      })}
      <Lane
        points={[
          [176, 54],
          [176, 72],
        ]}
        tone="idle"
        weight={1}
      />
      <Box x={106} y={72} w={140} h={26} role="gate">
        <Label x={176} y={85} size={9} weight={700} tone="on" mono>
          {copy.gateway}
        </Label>
      </Box>
      <path d={`M12 112H${WIDTH - 12}`} stroke={WIRE} strokeWidth={0.8} strokeDasharray="3 3" />
      <Label x={12} y={130} anchor="start" size={9.5} weight={600} tone="on">
        {copy.payments}
      </Label>
      {payments.map((cell, i) => {
        const on = index(cell) < lit;
        const x = 12 + i * 112;
        return (
          <g key={cell.file}>
            <Box x={x} y={140} w={104} h={24} role="worker" tone={cellTone(cell, on)}>
              <Label x={x + 7} y={152} anchor="start" size={8.5} mono tone="on">
                {fileName(cell.file)}
              </Label>
              {on && changed(cell) ? (
                <Label x={x + 98} y={152} anchor="end" size={8.5} mono weight={700} tone="fail">
                  {copy.diff(cell.added, cell.removed)}
                </Label>
              ) : null}
            </Box>
          </g>
        );
      })}
      <Lane
        points={[
          [176, 166],
          [176, 190],
        ]}
        tone="idle"
        weight={1}
      />
      <SdkBox copy={copy} swapped={swapped} y={190} />
      {ended ? (
        <Label x={WIDTH - 10} y={height - 12} anchor="end" size={11.5} weight={700} tone="probe">
          {copy.summary(summary.files, summary.checkout, summary.added, summary.removed)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: what the indirection costs ---------- */

function BenchScene({
  copy,
  share,
  ended,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}) {
  const { bench } = RECORDED;
  const pairs = [
    { title: copy.noop, direct: bench.noopDirect, adapter: bench.noopAdapter },
    { title: copy.charge, direct: bench.chargeDirect, adapter: bench.chargeAdapter },
  ] as const;
  const full = 190;
  const height = 236;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {pairs.map((pair, p) => {
        const top = 14 + p * 96;
        const max = Math.max(pair.direct.ns, pair.adapter.ns);
        const rows = [
          { label: copy.direct, value: pair.direct, tone: "on" as Tone },
          { label: copy.viaAdapter, value: pair.adapter, tone: "block" as Tone },
        ];
        return (
          <g key={pair.title}>
            <Label x={12} y={top + 6} anchor="start" size={9.5} weight={600} tone="on">
              {pair.title}
            </Label>
            <Label x={WIDTH - 12} y={top + 6} anchor="end" size={8.5} mono tone="idle">
              {copy.allocs(pair.direct.allocs, pair.adapter.allocs)}
            </Label>
            {rows.map((row, r) => {
              const y = top + 20 + r * 28;
              const w = barWidth(row.value.ns, max, full, share);
              return (
                <g key={row.label}>
                  <Label x={74} y={y + 9} anchor="end" size={8.5} tone="on">
                    {row.label}
                  </Label>
                  <rect
                    x={82}
                    y={y}
                    width={w}
                    height={18}
                    rx={3}
                    fill={toneColor(row.tone)}
                    fillOpacity={0.3}
                    stroke={toneColor(row.tone)}
                  />
                  {w > 0 ? (
                    <Label
                      x={82 + w + 6}
                      y={y + 9}
                      anchor="start"
                      size={8.5}
                      mono
                      weight={700}
                      tone="on"
                    >
                      {copy.ns(row.value.ns)}
                    </Label>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 10} y={height - 12} anchor="end" size={11.5} weight={700} tone="block">
          {copy.benchSummary(overheadNs("noop"), overheadNs("charge"))}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: the lint rule that keeps the SDK behind the adapter ---------- */

function BoundaryScene({
  copy,
  share,
  ended,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}) {
  const direct = CHECKOUT_FILES;
  const adapted = swapCells("adapted").filter((cell) => cell.part === "checkout");
  const lit = litCount(direct.length + adapted.length + 1, share);
  const height = 196;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={176} y={14} size={9} mono weight={600} tone="on">
        {copy.depguard}
      </Label>
      <Label x={12} y={36} anchor="start" size={9.5} weight={600} tone="on">
        {copy.directState}
      </Label>
      {direct.map((file, index) => (
        <SmallCell
          key={file}
          file={file}
          x={rowX(index)}
          y={46}
          tone={index < lit ? "fail" : undefined}
        />
      ))}
      <path d={`M12 86H${WIDTH - 12}`} stroke={WIRE} strokeWidth={0.8} strokeDasharray="3 3" />
      <Label x={12} y={104} anchor="start" size={9.5} weight={600} tone="on">
        {copy.adaptedState}
      </Label>
      {adapted.map((cell, index) => (
        <SmallCell
          key={cell.file}
          file={cell.file}
          x={rowX(index)}
          y={114}
          tone={direct.length + index < lit ? "probe" : undefined}
        />
      ))}
      <SmallCell
        file="payments/acme.go"
        x={rowX(4)}
        y={114}
        tone={direct.length + adapted.length < lit ? "block" : undefined}
        below={direct.length + adapted.length < lit ? copy.allowed : undefined}
        belowTone="block"
      />
      {ended ? (
        <Label x={WIDTH - 10} y={height - 10} anchor="end" size={11.5} weight={700} tone="probe">
          {copy.depguardSummary(RECORDED.depguard.directBefore, RECORDED.depguard.adaptedBefore)}
        </Label>
      ) : null}
    </Diagram>
  );
}
