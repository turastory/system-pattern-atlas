import { COPY } from "@/entities/pattern/catalog/bounded-context/copy";
import { RECORDED } from "@/entities/pattern/catalog/bounded-context/recordedRuns";
import {
  fieldUse,
  fileCells,
  summaryOf,
  type FileCell,
  type Part,
  type SceneId,
} from "@/entities/pattern/catalog/bounded-context/simulation";
import { CHANGE_AT, cellTone, litCount } from "@/entities/pattern/catalog/bounded-context/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene, looping with no controls. */
export function BoundedContextScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  switch (scene) {
    case "shared":
      return <SharedScene copy={copy} share={share} ended={ended} />;
    case "changeShared":
      return <ChangeScene copy={copy} share={share} ended={ended} variant="shared" />;
    case "changeContexts":
      return <ChangeScene copy={copy} share={share} ended={ended} variant="contexts" />;
    case "language":
      return <LanguageScene copy={copy} share={share} />;
    case "translate":
      return <TranslateScene copy={copy} share={share} ended={ended} />;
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

/** A file of the lab with its error count once lit. */
function Cell({
  cell,
  x,
  y,
  lit,
  copy,
}: {
  readonly cell: FileCell;
  readonly x: number;
  readonly y: number;
  readonly lit: boolean;
  readonly copy: Copy;
}) {
  const tone = cellTone(cell, lit);
  const name = cell.file.split("/")[1] ?? cell.file;
  return (
    <Box x={x} y={y} w={104} h={24} role="worker" tone={tone}>
      <Label x={x + 7} y={y + 12} anchor="start" size={8.5} mono tone="on">
        {name}
      </Label>
      {lit && cell.errors > 0 ? (
        <Label x={x + 98} y={y + 12} anchor="end" size={8.5} mono weight={700} tone="fail">
          {copy.errors(cell.errors)}
        </Label>
      ) : null}
    </Box>
  );
}

/* ---------- Chapter 1: one model, two teams ---------- */

function SharedScene({
  copy,
  share,
  ended,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}) {
  const use = fieldUse();
  const shown = Math.min(use.length, Math.floor((share / 0.85) * use.length) + 1);
  const rowH = 15;
  const top = 34;
  const height = top + use.length * rowH + 38;
  const both = use.filter((item) => item.billing && item.shipping).length;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={116} y={top - 22} w={120} h={use.length * rowH + 26} role="store" />
      <Label x={176} y={top - 11} size={9.5} weight={700} tone="on">
        {copy.customer}
      </Label>
      <Label x={50} y={top - 11} size={10} weight={600} tone="on">
        {copy.billing}
      </Label>
      <Label x={302} y={top - 11} size={10} weight={600} tone="on">
        {copy.shipping}
      </Label>
      {use.map((item, index) => {
        const y = top + 8 + index * rowH;
        const lit = index < shown;
        return (
          <g key={item.field}>
            <Label x={176} y={y} size={8.5} mono tone={lit ? "on" : "idle"}>
              {item.field}
            </Label>
            {lit && item.billing ? (
              <Lane
                points={[
                  [112, y],
                  [70, y],
                ]}
                tone="on"
                weight={1.4}
                arrow={false}
              />
            ) : null}
            {lit && item.shipping ? (
              <Lane
                points={[
                  [240, y],
                  [282, y],
                ]}
                tone="on"
                weight={1.4}
                arrow={false}
              />
            ) : null}
            {lit && item.billing && item.shipping ? (
              <rect
                x={120}
                y={y - 7}
                width={112}
                height={14}
                rx={3}
                fill="none"
                stroke={toneColor("block")}
              />
            ) : null}
            {lit && !item.billing && !item.shipping ? (
              <Label x={240} y={y} anchor="start" size={8} tone="idle">
                {copy.unused}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 10} y={height - 12} anchor="end" size={11.5} weight={700} tone="block">
          {copy.used(RECORDED.usedBy.billing.length, RECORDED.usedBy.shipping.length, both)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapters 2 and 3: the same shipping change, two layouts ---------- */

const COLUMN_X: Record<Part, number> = { billing: 12, boundary: 124, shipping: 236 };

function ChangeScene({
  copy,
  share,
  ended,
  variant,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
  readonly variant: "shared" | "contexts";
}) {
  const cells = fileCells("addresses", variant);
  const lit = litCount(cells.length, share);
  const changed = share >= CHANGE_AT;
  const summary = summaryOf("addresses", variant);
  const height = 232;
  const rows: Record<Part, number> = { billing: 0, shipping: 0, boundary: 0 };
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {variant === "shared" ? (
        <Box x={96} y={10} w={160} h={30} role="store" tone={changed ? "block" : undefined}>
          <Label x={176} y={25} size={9.5} weight={700} tone="on">
            {copy.customer}
          </Label>
        </Box>
      ) : (
        <g>
          <Box x={12} y={10} w={104} h={30} role="store">
            <Label x={64} y={25} size={9} weight={700} tone="on" mono>
              BillingAccount
            </Label>
          </Box>
          <Box x={236} y={10} w={104} h={30} role="store" tone={changed ? "block" : undefined}>
            <Label x={288} y={25} size={9} weight={700} tone="on" mono>
              Recipient
            </Label>
          </Box>
        </g>
      )}
      {changed ? (
        <Label x={176} y={56} size={8.5} mono tone="block" weight={600}>
          {variant === "shared" ? copy.change.addresses : copy.change.deliveryAddresses}
        </Label>
      ) : null}
      {(variant === "shared"
        ? (["billing", "shipping"] as const)
        : (["billing", "boundary", "shipping"] as const)
      ).map((part) => (
        <Label key={part} x={COLUMN_X[part] + 52} y={80} size={9.5} weight={600} tone="on">
          {copy[part]}
        </Label>
      ))}
      {cells.map((cell, index) => {
        const row = rows[cell.part]++;
        return (
          <Cell
            key={cell.file}
            cell={cell}
            x={COLUMN_X[cell.part]}
            y={92 + row * 32}
            lit={index < lit}
            copy={copy}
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
          tone={summary.billing > 0 ? "fail" : "probe"}
        >
          {copy.summary(summary.errors, summary.files, summary.billing)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: one word, two meanings ---------- */

function LanguageScene({ copy, share }: { readonly copy: Copy; readonly share: number }) {
  const pairs = [
    {
      word: copy.word.address,
      left: ["billingAddress", copy.meaning.billingAddress],
      right: ["deliveryAddresses", copy.meaning.deliveryAddresses],
    },
    {
      word: copy.word.name,
      left: ["legalName", copy.meaning.legalName],
      right: ["name", copy.meaning.name],
    },
  ] as const;
  const height = 206;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={64} y={18} size={10} weight={600} tone="on">
        {copy.billing}
      </Label>
      <Label x={288} y={18} size={10} weight={600} tone="on">
        {copy.shipping}
      </Label>
      {pairs.map((pair, index) => {
        const y = 62 + index * 84;
        const open = share > 0.2 + index * 0.3;
        return (
          <g key={pair.word}>
            <Box x={136} y={y - 15} w={80} h={30} role="client">
              <Label x={176} y={y} size={10} weight={700} tone="on">
                {pair.word}
              </Label>
            </Box>
            {open ? (
              <g>
                <Lane
                  points={[
                    [136, y],
                    [118, y],
                  ]}
                  tone="block"
                  weight={1.2}
                />
                <Lane
                  points={[
                    [216, y],
                    [234, y],
                  ]}
                  tone="block"
                  weight={1.2}
                />
                <Box x={10} y={y - 22} w={108} h={44} role="store">
                  <Label x={64} y={y - 8} size={8.5} mono tone="on" weight={600}>
                    {pair.left[0]}
                  </Label>
                  <Label x={64} y={y + 9} size={8.5}>
                    {pair.left[1]}
                  </Label>
                </Box>
                <Box x={234} y={y - 22} w={108} h={44} role="store">
                  <Label x={288} y={y - 8} size={8.5} mono tone="on" weight={600}>
                    {pair.right[0]}
                  </Label>
                  <Label x={288} y={y + 9} size={8.5}>
                    {pair.right[1]}
                  </Label>
                </Box>
              </g>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/* ---------- Chapter 5: translate at the boundary ---------- */

function TranslateScene({
  copy,
  share,
  ended,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}) {
  const cells = fileCells("rename", "contexts");
  const changed = share >= CHANGE_AT;
  const lit = litCount(cells.length, share);
  const shared = summaryOf("rename", "shared");
  const contexts = summaryOf("rename", "contexts");
  const height = 250;
  const translators = cells.filter((cell) => cell.part === "boundary");
  const domain = cells.filter((cell) => cell.part !== "boundary");
  const index = (cell: FileCell) => cells.indexOf(cell);
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={106} y={10} w={140} h={30} role="queue" tone={changed ? "block" : undefined}>
        <Label x={176} y={25} size={9} weight={700} mono tone="on">
          {copy.event}
        </Label>
      </Box>
      {changed ? (
        <Label x={176} y={54} size={8.5} mono tone="block" weight={600}>
          {copy.change.rename}
        </Label>
      ) : null}
      <Lane
        points={[
          [106, 25],
          [64, 66],
        ]}
        tone="idle"
        weight={1}
      />
      <Lane
        points={[
          [246, 25],
          [288, 66],
        ]}
        tone="idle"
        weight={1}
      />
      {translators.map((cell) => (
        <Cell
          key={cell.file}
          cell={cell}
          x={cell.file.startsWith("billing") ? 12 : 236}
          y={68}
          lit={index(cell) < lit}
          copy={copy}
        />
      ))}
      <Label x={176} y={80} size={9} weight={600} tone="on">
        {copy.boundary}
      </Label>
      {(["billing", "shipping"] as const).map((part) => (
        <Label key={part} x={COLUMN_X[part] + 52} y={110} size={9.5} weight={600} tone="on">
          {copy[part]}
        </Label>
      ))}
      {domain.map((cell) => {
        const row = domain.filter((other) => other.part === cell.part).indexOf(cell);
        return (
          <Cell
            key={cell.file}
            cell={cell}
            x={COLUMN_X[cell.part]}
            y={120 + row * 30}
            lit={index(cell) < lit}
            copy={copy}
          />
        );
      })}
      <path d={`M12 98H${WIDTH - 12}`} stroke={WIRE} strokeWidth={0.8} strokeDasharray="3 3" />
      {ended ? (
        <Label x={WIDTH - 10} y={height - 12} anchor="end" size={11} weight={700} tone="probe">
          {copy.renameSummary(shared.errors, contexts.errors)}
        </Label>
      ) : null}
    </Diagram>
  );
}
