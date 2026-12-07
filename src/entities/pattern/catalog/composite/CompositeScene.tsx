import { COPY } from "@/entities/pattern/catalog/composite/copy";
import { OPERATIONS, RECORDED } from "@/entities/pattern/catalog/composite/recordedRuns";
import { resultsAfterKind, type SceneId } from "@/entities/pattern/catalog/composite/simulation";
import {
  barWidth,
  EVENT_AT,
  litCount,
  treeRows,
  type NodeKind,
} from "@/entities/pattern/catalog/composite/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Role, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene, looping with no controls. */
export function CompositeScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "switches":
      return <SwitchesScene {...props} />;
    case "newKind":
      return <NewKindScene {...props} />;
    case "composite":
      return <CompositeTypesScene {...props} />;
    case "newOp":
      return <NewOpScene {...props} />;
    case "safety":
      return <SafetyScene {...props} />;
    case "deep":
      return <DeepScene {...props} />;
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
  readonly role?: Role;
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
        rx={4}
        fill={state ? toneColor(tone) : ROLE_FILL[role]}
        fillOpacity={state ? 0.16 : 1}
        stroke={state ? toneColor(tone) : INK}
        strokeWidth={state ? 1.5 : 1}
      />
      {children}
    </g>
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

const ROLE_OF: Record<NodeKind, Role> = { bundle: "store", product: "service", giftCard: "cache" };

/** The cart tree as an indented list on the left; the gift card row lights up when `newTone`. */
function Tree({
  copy,
  withGiftCard,
  newTone,
}: {
  readonly copy: Copy;
  readonly withGiftCard: boolean;
  readonly newTone?: Tone;
}) {
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={9} weight={700} tone="on">
        {copy.tree}
      </Label>
      {treeRows(withGiftCard).map((row, index) => {
        const x = 10 + row.depth * 14;
        const y = 28 + index * 22;
        const w = 156 - row.depth * 14;
        return (
          <g key={row.name}>
            {row.depth > 0 ? (
              <path
                d={`M ${x - 8} ${y - 6} V ${y + 9} H ${x}`}
                fill="none"
                stroke={WIRE}
                strokeWidth={1}
              />
            ) : null}
            <Box
              x={x}
              y={y}
              w={w}
              h={18}
              role={ROLE_OF[row.kind]}
              tone={row.kind === "giftCard" ? newTone : undefined}
            >
              <Label x={x + 6} y={y + 9.5} anchor="start" size={8} mono tone="on">
                {row.name}
              </Label>
              <Label x={x + w - 6} y={y + 9.5} anchor="end" size={8} mono>
                {row.kind === "bundle" ? copy.bundleValue(row.value) : copy.leafValue(row.value)}
              </Label>
            </Box>
          </g>
        );
      })}
    </g>
  );
}

const OPS_X = 186;
const OPS_W = 158;
const opY = (index: number) => 28 + index * 42;

/** The four operation boxes on the right; `line` draws each box's second line. */
function Ops({
  copy,
  tones,
  line,
}: {
  readonly copy: Copy;
  readonly tones: readonly (Tone | undefined)[];
  readonly line: (index: number, x: number, y: number) => React.ReactNode;
}) {
  return (
    <g>
      <Label x={OPS_X} y={16} anchor="start" size={9} weight={700} tone="on">
        {copy.ops}
      </Label>
      {OPERATIONS.map((operation, index) => {
        const y = opY(index);
        return (
          <Box key={operation} x={OPS_X} y={y} w={OPS_W} h={36} role="worker" tone={tones[index]}>
            <Label x={OPS_X + 8} y={y + 10} anchor="start" size={8.5} mono weight={700} tone="on">
              {operation}
            </Label>
            {line(index, OPS_X + 8, y + 25)}
          </Box>
        );
      })}
    </g>
  );
}

/* ---------- Chapter 1: a type switch in every operation ---------- */

function SwitchesScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(OPERATIONS.length * 2, share);
  const height = 222;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Tree copy={copy} withGiftCard={false} />
      <Ops
        copy={copy}
        tones={OPERATIONS.map(() => undefined)}
        line={(index, x, y) =>
          (["Product", "Bundle"] as const).map((kind, k) => {
            const on = index * 2 + k < lit;
            return (
              <g key={kind}>
                <rect
                  x={x + k * 64}
                  y={y - 6.5}
                  width={58}
                  height={13}
                  rx={2}
                  fill={on ? ROLE_FILL[kind === "Bundle" ? "store" : "service"] : "none"}
                  stroke={on ? INK : WIRE}
                  strokeWidth={0.8}
                />
                <Label x={x + k * 64 + 29} y={y} size={7.5} mono tone={on ? "on" : "idle"}>
                  {`case ${kind}`}
                </Label>
              </g>
            );
          })
        }
      />
      {ended ? (
        <Summary
          text={copy.switchSummary(
            RECORDED.count.switchy.typeSwitches,
            RECORDED.count.switchy.caseClauses,
          )}
          y={height - 12}
          tone="on"
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: a new kind falls through three switches ---------- */

function NewKindScene({ copy, share, ended }: SceneProps) {
  const added = share >= EVENT_AT;
  const lit = litCount(OPERATIONS.length, share);
  const results = resultsAfterKind();
  const height = 222;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Tree copy={copy} withGiftCard={added} newTone={added ? "probe" : undefined} />
      <Ops
        copy={copy}
        tones={results.map((result, index) =>
          index < lit ? (result.wrong ? "fail" : "probe") : undefined,
        )}
        line={(index, x, y) => {
          const result = results[index];
          if (!result || index >= lit) return null;
          return (
            <Label x={x} y={y} anchor="start" size={8} mono tone={result.wrong ? "fail" : "probe"}>
              {copy.got(result.got, result.want)}
            </Label>
          );
        }}
      />
      {ended ? (
        <>
          <Label x={10} y={176} anchor="start" size={8.5} mono weight={700} tone="block">
            {copy.lintLine(RECORDED.lint.kind)}
          </Label>
          <Summary
            text={copy.kindSummary(RECORDED.totals.kindSwitchy.wrongOps, OPERATIONS.length)}
            y={height - 12}
            tone="fail"
          />
        </>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: one interface, a new kind is one new type ---------- */

const TYPES = ["Item", "Product", "Bundle", "GiftCard"] as const;

function CompositeTypesScene({ copy, share, ended }: SceneProps) {
  const added = share >= EVENT_AT;
  const lit = litCount(OPERATIONS.length, share);
  const height = 222;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Tree copy={copy} withGiftCard={added} newTone={added ? "probe" : undefined} />
      <Label x={OPS_X} y={16} anchor="start" size={9} weight={700} tone="on">
        {copy.compCol}
      </Label>
      {TYPES.map((name, index) => {
        const y = opY(index);
        const isNew = name === "GiftCard";
        if (isNew && !added) return null;
        return (
          <Box
            key={name}
            x={OPS_X}
            y={y}
            w={OPS_W}
            h={36}
            role={name === "Item" ? "gate" : "worker"}
            tone={isNew ? "probe" : undefined}
          >
            <Label x={OPS_X + 8} y={y + 10} anchor="start" size={8.5} mono weight={700} tone="on">
              {name}
            </Label>
            {isNew ? (
              OPERATIONS.map((operation, k) => (
                <g key={operation}>
                  <rect
                    x={OPS_X + 8 + k * 36}
                    y={y + 18.5}
                    width={33}
                    height={13}
                    rx={2}
                    fill={k < lit ? ROLE_FILL.service : "none"}
                    stroke={k < lit ? INK : WIRE}
                    strokeWidth={0.8}
                  />
                  <Label
                    x={OPS_X + 8 + k * 36 + 16.5}
                    y={y + 25}
                    size={6.5}
                    mono
                    tone={k < lit ? "on" : "idle"}
                  >
                    {operation}
                  </Label>
                </g>
              ))
            ) : (
              <Label x={OPS_X + 8} y={y + 25} anchor="start" size={8}>
                {copy.unchanged}
              </Label>
            )}
          </Box>
        );
      })}
      {ended ? (
        <>
          <Label x={10} y={176} anchor="start" size={8.5} mono tone="block">
            {copy.missingLine(RECORDED.missing.method)}
          </Label>
          <Summary
            text={copy.compSummary(RECORDED.diff.kindComp.changed, OPERATIONS.length)}
            y={height - 12}
            tone="probe"
          />
        </>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: a new operation touches every type ---------- */

const SWITCH_FILES = ["price.go", "weight.go", "count.go", "render.go", "names.go"] as const;
const COMP_FILES = ["item.go", "product.go", "bundle.go", "giftcard.go"] as const;

function NewOpScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(COMP_FILES.length, share);
  const height = 214;
  const column = (
    x: number,
    title: string,
    rows: readonly { file: string; tone?: Tone; status: string }[],
  ) => (
    <g>
      <Label x={x} y={16} anchor="start" size={9} weight={700} tone="on">
        {title}
      </Label>
      {rows.map((row, index) => {
        const y = 28 + index * 30;
        return (
          <Box key={row.file} x={x} y={y} w={164} h={24} role="worker" tone={row.tone}>
            <Label x={x + 8} y={y + 12} anchor="start" size={8} mono tone="on">
              {row.file}
            </Label>
            <Label x={x + 156} y={y + 12} anchor="end" size={8} tone={row.tone ?? "idle"}>
              {row.status}
            </Label>
          </Box>
        );
      })}
    </g>
  );
  const switchRows = SWITCH_FILES.map((file) => {
    const isNew = file === "names.go";
    return {
      file,
      ...(isNew && lit > 0 ? { tone: "probe" as const } : {}),
      status: isNew ? (lit > 0 ? copy.newFunc : "") : copy.unchanged,
    };
  });
  const compRows = COMP_FILES.map((file, index) => {
    const on = index < lit;
    return { file, ...(on ? { tone: "block" as const } : {}), status: on ? copy.edited : "" };
  });
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {column(8, copy.switchCol, switchRows)}
      {column(180, copy.compCol, compRows)}
      {ended ? (
        <Summary
          text={copy.opSummary(RECORDED.diff.opSwitchy.added, RECORDED.diff.opComp.added)}
          y={height - 12}
          tone="block"
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: add() on every item, or only on bundles ---------- */

function SafetyScene({ copy, share, ended }: SceneProps) {
  const step = litCount(3, share);
  const height = 190;
  const row = (y: number, title: string, steps: readonly { text: string; tone?: Tone }[]) => (
    <g>
      <Label x={8} y={y} anchor="start" size={9} weight={700} tone="on">
        {title}
      </Label>
      {steps.map((item, index) => {
        const x = [8, 124, 240][index] ?? 8;
        const w = index === 2 ? 104 : 100;
        const on = index < step;
        return (
          <g key={index}>
            {index > 0 ? (
              <line
                x1={x - 16}
                y1={y + 29}
                x2={x - 2}
                y2={y + 29}
                stroke={on ? INK : WIRE}
                strokeWidth={1}
              />
            ) : null}
            <Box x={x} y={y + 12} w={w} h={34} role="worker" tone={on ? item.tone : undefined}>
              <Label
                x={x + w / 2}
                y={y + 29}
                size={index === 0 ? 8.5 : 7.5}
                mono={index === 0}
                tone={on ? (item.tone ?? "on") : "idle"}
              >
                {on ? item.text : ""}
              </Label>
            </Box>
          </g>
        );
      })}
    </g>
  );
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {row(14, copy.transparent, [
        { text: copy.call },
        { text: copy.tscOk },
        { text: copy.threw, tone: "fail" },
      ])}
      {row(84, copy.safe, [
        { text: copy.call },
        { text: copy.tscError(RECORDED.ts.safe.code), tone: "probe" },
        { text: copy.stopped },
      ])}
      {ended ? <Summary text={copy.safetySummary} y={height - 12} tone="on" /> : null}
    </Diagram>
  );
}

/* ---------- Chapter 6: deep trees and the call stack ---------- */

const DEPTHS = [10, 1000, 100000] as const;

function DeepScene({ copy, share, ended }: SceneProps) {
  const height = 246;
  const { ts, bench } = RECORDED;
  const full = 336;
  const logShare = (depth: number) => Math.log10(depth) / Math.log10(ts.iterativeDepth);
  const recW = barWidth(logShare(ts.maxRecursiveDepth), 1, full, share);
  const stackW = barWidth(1, 1, full, share);
  const maxNs = Math.max(...DEPTHS.map((depth) => bench.Iterative[depth]));
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={8.5} weight={700} tone="on">
        {copy.nodeDepth}
      </Label>
      <rect
        x={8}
        y={22}
        width={recW}
        height={12}
        rx={2}
        fill={toneColor("fail")}
        fillOpacity={0.3}
        stroke={toneColor("fail")}
        strokeWidth={1}
      />
      {ended ? (
        <Label x={8 + recW + 5} y={28.5} anchor="start" size={8} mono tone="fail">
          {copy.failAt(ts.firstFailingDepth)}
        </Label>
      ) : null}
      <Label x={8} y={50} anchor="start" size={8.5} weight={700} tone="on">
        {copy.nodeStack}
      </Label>
      <rect
        x={8}
        y={58}
        width={stackW}
        height={12}
        rx={2}
        fill={toneColor("probe")}
        fillOpacity={0.3}
        stroke={toneColor("probe")}
        strokeWidth={1}
      />
      {ended ? (
        <Label x={344} y={80} anchor="end" size={8} mono tone="probe">
          {copy.depthLabel(ts.iterativeDepth)}
        </Label>
      ) : null}
      <Label x={8} y={102} anchor="start" size={8.5} weight={700} tone="on">
        {copy.goTitle}
      </Label>
      {DEPTHS.map((depth, index) => {
        const y = 114 + index * 30;
        const rec = bench.Recursive[depth];
        const it = bench.Iterative[depth];
        const recBar = barWidth(rec, maxNs, 240, share);
        const itBar = barWidth(it, maxNs, 240, share);
        return (
          <g key={depth}>
            <Label x={8} y={y + 10} anchor="start" size={8} mono>
              {copy.depthShort(depth)}
            </Label>
            <rect x={44} y={y} width={recBar} height={9} rx={1.5} fill={INK} />
            <rect x={44} y={y + 11} width={itBar} height={9} rx={1.5} fill={WIRE} />
            {ended ? (
              <>
                <Label x={44 + recBar + 4} y={y + 4.5} anchor="start" size={7.5} mono tone="on">
                  {`${rec}`}
                </Label>
                <Label x={44 + itBar + 4} y={y + 15.5} anchor="start" size={7.5} mono>
                  {`${it}`}
                </Label>
              </>
            ) : null}
          </g>
        );
      })}
      <rect x={8} y={208} width={8} height={8} rx={1.5} fill={INK} />
      <Label x={20} y={212} anchor="start" size={8}>
        {copy.recursive}
      </Label>
      <rect x={80} y={208} width={8} height={8} rx={1.5} fill={WIRE} />
      <Label x={92} y={212} anchor="start" size={8}>
        {copy.iterative}
      </Label>
      {ended ? (
        <Summary text={copy.deepSummary(ts.firstFailingDepth)} y={height - 10} tone="fail" />
      ) : null}
    </Diagram>
  );
}
