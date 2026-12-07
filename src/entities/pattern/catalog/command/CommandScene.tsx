import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/command/copy";
import { COMMAND_TYPES, INVOKERS, RECORDED } from "@/entities/pattern/catalog/command/recordedRuns";
import {
  DELIVERIES,
  stockAfter,
  summaryOf,
  touched,
  UNDO_RUN,
  type SceneId,
} from "@/entities/pattern/catalog/command/simulation";
import {
  CHANGE_AT,
  cellTone,
  historyAt,
  litCount,
  rowY,
} from "@/entities/pattern/catalog/command/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, type Role, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;
const RECEIVER_METHODS = ["SetPrice", "Rename", "AdjustStock"] as const;

type Copy = (typeof COPY)[keyof typeof COPY];
interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

/** One chapter's scene, looping with no controls. */
export function CommandScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "direct":
      return <DirectScene {...props} />;
    case "addDirect":
      return <AddDirectScene {...props} />;
    case "addCommand":
      return <AddCommandScene {...props} />;
    case "undo":
      return <UndoScene {...props} />;
    case "queue":
      return <QueueScene {...props} />;
  }
}

function Box({
  x,
  y,
  w,
  h,
  role = "worker",
  tone,
  children,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly role?: Role;
  readonly tone?: Tone;
  readonly children?: ReactNode;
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

function NamedBox({
  x,
  y,
  w,
  name,
  role,
  tone,
  size = 8.5,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly name: string;
  readonly role?: Role;
  readonly tone?: Tone;
  readonly size?: number;
}) {
  return (
    <Box x={x} y={y} w={w} h={24} role={role} tone={tone}>
      <Label x={x + w / 2} y={y + 12} size={size} mono tone="on">
        {name}
      </Label>
    </Box>
  );
}

/** A file or command cell: its name on the left and, once lit and changed, its diff on the right. */
function DiffCell({
  x,
  y,
  w,
  name,
  diff,
  lit,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly name: string;
  readonly diff: { readonly added: number; readonly removed: number };
  readonly lit: boolean;
}) {
  const changed = touched(diff);
  return (
    <Box x={x} y={y} w={w} h={22} tone={cellTone(changed, lit)}>
      <Label x={x + 6} y={y + 11} anchor="start" size={8} mono tone="on">
        {name}
      </Label>
      {lit && changed ? (
        <Label x={x + w - 6} y={y + 11} anchor="end" size={8} mono weight={700} tone="fail">
          {`+${diff.added} -${diff.removed}`}
        </Label>
      ) : null}
    </Box>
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
    <Label x={WIDTH - 10} y={y} anchor="end" size={11.5} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

function Headers({ copy, right }: { readonly copy: Copy; readonly right: string }) {
  return (
    <g>
      <Label x={12} y={14} anchor="start" size={9.5} weight={600} tone="on">
        {copy.invokers}
      </Label>
      <Label x={WIDTH - 10} y={14} anchor="end" size={9.5} weight={600} tone="on">
        {right}
      </Label>
    </g>
  );
}

const fileDiff = (variant: "direct" | "command", file: string) => {
  const diff = RECORDED.change[variant].find((item) => item.file === file);
  return { added: diff?.added ?? 0, removed: diff?.removed ?? 0 };
};

/* ---------- Chapter 1: every invoker calls the catalog and switches on the action ---------- */

function DirectScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(INVOKERS.length, share);
  const { directBefore } = RECORDED.shape;
  const height = 214;
  const [top, bottom] = [30, 174];
  const methodY = (index: number) => 78 + index * 27;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Headers copy={copy} right={copy.catalog} />
      {INVOKERS.map((invoker, i) =>
        RECEIVER_METHODS.map((method, m) => (
          <Lane
            key={`${invoker}-${method}`}
            points={[
              [82, rowY(i, INVOKERS.length, top, bottom)],
              [232, methodY(m)],
            ]}
            tone={i < lit ? "block" : "idle"}
            weight={i < lit ? 1.2 : 0.6}
            arrow={false}
          />
        )),
      )}
      {INVOKERS.map((invoker, index) => {
        const y = rowY(index, INVOKERS.length, top, bottom);
        const counts = RECORDED.perInvoker.direct[index];
        return (
          <g key={invoker}>
            <NamedBox
              x={12}
              y={y - 12}
              w={70}
              name={invoker}
              role="client"
              tone={index < lit ? "block" : undefined}
            />
            {index < lit && counts ? (
              <Label x={47} y={y + 20} size={8} mono tone="block">
                {copy.counts(counts.calls, counts.cases)}
              </Label>
            ) : null}
          </g>
        );
      })}
      <Box x={232} y={44} w={110} h={104} role="store">
        <Label x={287} y={57} size={9} mono weight={700} tone="on">
          {copy.catalog}
        </Label>
      </Box>
      {RECEIVER_METHODS.map((method, index) => (
        <NamedBox
          key={method}
          x={242}
          y={methodY(index) - 10}
          w={90}
          name={method}
          role="service"
          size={8}
        />
      ))}
      {ended ? (
        <Summary
          y={height - 12}
          tone="block"
          text={copy.directSummary(directBefore.calls, directBefore.cases)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: a new action reaches every invoker ---------- */

function AddDirectScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(INVOKERS.length, share);
  const summary = summaryOf("direct");
  const changed = share >= CHANGE_AT;
  const height = 196;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <NamedBox
        x={131}
        y={8}
        w={90}
        name={copy.catalog}
        role="store"
        tone={changed ? "block" : undefined}
      />
      {changed ? (
        <Label x={176} y={44} size={8.5} mono weight={600} tone="block">
          {copy.newAction}
        </Label>
      ) : null}
      {INVOKERS.map((invoker, index) => {
        const y = 62 + index * 32;
        const on = index < lit;
        return (
          <g key={invoker}>
            <Label x={12} y={y + 11} anchor="start" size={9} weight={600} tone="on">
              {invoker}
            </Label>
            <DiffCell
              x={52}
              y={y}
              w={150}
              name={`${invoker}/${invoker}.go`}
              diff={fileDiff("direct", `${invoker}/${invoker}.go`)}
              lit={on}
            />
            <DiffCell
              x={210}
              y={y}
              w={132}
              name={copy.test}
              diff={fileDiff("direct", `${invoker}/${invoker}_test.go`)}
              lit={on}
            />
          </g>
        );
      })}
      {ended ? (
        <Summary
          y={height - 12}
          tone="fail"
          text={copy.changeSummary(summary.invokerFiles, summary.added, summary.removed)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: the same action as one more command ---------- */

function AddCommandScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(INVOKERS.length + 2, share);
  const summary = summaryOf("command");
  const height = 236;
  const [top, bottom] = [30, 174];
  const mid = (top + bottom) / 2;
  const cellY = (index: number) => 26 + index * 28;
  const discount = fileDiff("command", "commands/discount.go");
  const discountTest = fileDiff("command", "commands/discount_test.go");
  const registry = fileDiff("command", "commands/registry.go");
  const newCommandLit = lit > INVOKERS.length;
  const registryLit = lit > INVOKERS.length + 1;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Headers copy={copy} right={copy.catalog} />
      <Label x={180} y={14} size={9.5} weight={600} tone="on">
        {copy.commands}
      </Label>
      {INVOKERS.map((invoker, index) => (
        <Lane
          key={invoker}
          points={[
            [72, rowY(index, INVOKERS.length, top, bottom)],
            [120, mid],
          ]}
          tone="idle"
          weight={0.8}
          arrow={false}
        />
      ))}
      <Lane
        points={[
          [240, mid],
          [272, mid],
        ]}
        tone="idle"
        weight={0.8}
      />
      {INVOKERS.map((invoker, index) => (
        <NamedBox
          key={invoker}
          x={12}
          y={rowY(index, INVOKERS.length, top, bottom) - 12}
          w={60}
          name={invoker}
          role="client"
          tone={cellTone(false, index < lit)}
        />
      ))}
      {COMMAND_TYPES.map((type, index) => {
        const isNew = type === "apply-discount";
        if (isNew && share < CHANGE_AT) return null;
        return (
          <DiffCell
            key={type}
            x={120}
            y={cellY(index)}
            w={120}
            name={type}
            diff={
              isNew
                ? {
                    added: discount.added + discountTest.added,
                    removed: discount.removed + discountTest.removed,
                  }
                : { added: 0, removed: 0 }
            }
            lit={isNew && newCommandLit}
          />
        );
      })}
      <DiffCell
        x={120}
        y={cellY(COMMAND_TYPES.length) + 4}
        w={120}
        name={copy.registry}
        diff={registry}
        lit={registryLit}
      />
      <NamedBox x={272} y={mid - 12} w={70} name={copy.catalog} role="store" />
      {ended ? (
        <Summary
          y={height - 12}
          tone="probe"
          text={copy.commandSummary(
            summary.invokerFiles,
            summary.files,
            summary.added,
            summary.removed,
          )}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: undo and redo through one history ---------- */

function UndoScene({ copy, share, ended }: SceneProps) {
  const { executed, undone } = historyAt(UNDO_RUN.length, share);
  const { undo, drift } = RECORDED;
  const height = 210;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={9.5} weight={600} tone="on">
        {copy.history}
      </Label>
      {UNDO_RUN.map((step, index) => {
        if (index >= executed) return null;
        // Undo runs from the newest command back to the oldest.
        const isUndone = index >= UNDO_RUN.length - undone;
        const y = 26 + index * 28;
        return (
          <Box key={step} x={12} y={y} w={230} h={22} tone={isUndone ? "probe" : "block"}>
            <Label x={20} y={y + 11} anchor="start" size={8} mono tone="on">
              {step}
            </Label>
            <Label
              x={234}
              y={y + 11}
              anchor="end"
              size={8}
              mono
              weight={700}
              tone={isUndone ? "probe" : "block"}
            >
              {isUndone ? copy.undone : copy.executed}
            </Label>
          </Box>
        );
      })}
      <NamedBox x={262} y={60} w={80} name={copy.catalog} role="store" />
      {ended ? (
        <g>
          <Label x={WIDTH - 10} y={height - 34} anchor="end" size={9.5} mono tone="on">
            {copy.drift(drift.cycles, drift.stored.end, drift.inverse.end)}
          </Label>
          <Summary y={height - 12} tone="probe" text={copy.undoSummary(undo.undone)} />
        </g>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: a queued command delivered twice ---------- */

function QueueScene({ copy, share, ended }: SceneProps) {
  const delivered = share < CHANGE_AT ? 0 : share < 0.5 ? 1 : 2;
  const { retry, deadLetter } = RECORDED;
  const height = 222;
  const rows = [
    { label: copy.noKey, useKey: false, y: 92, tone: "fail" as Tone },
    { label: copy.withKey, useKey: true, y: 130, tone: "probe" as Tone },
  ];
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Lane
        points={[
          [102, 26],
          [250, 26],
        ]}
        tone={delivered > 0 ? "on" : "idle"}
        weight={1.2}
      />
      <NamedBox x={12} y={14} w={90} name={copy.queue} role="queue" />
      <NamedBox x={250} y={14} w={92} name={copy.worker} role="worker" />
      {delivered > 0 ? (
        <Label x={176} y={18} size={8} mono tone="on">
          {`${DELIVERIES[delivered - 1]?.message} #${delivered}`}
        </Label>
      ) : null}
      {delivered > 1 || (delivered === 1 && share > 0.35) ? (
        <Label x={176} y={46} size={8.5} mono weight={600} tone="block">
          {copy.ackLost}
        </Label>
      ) : null}
      {rows.map((row) => (
        <g key={row.label}>
          <Label x={12} y={row.y + 12} anchor="start" size={9} weight={600} tone="on">
            {row.label}
          </Label>
          <NamedBox
            x={130}
            y={row.y}
            w={90}
            name={copy.catalog}
            role="store"
            tone={delivered === 2 ? row.tone : undefined}
          />
          <Label
            x={WIDTH - 10}
            y={row.y + 12}
            anchor="end"
            size={9}
            mono
            weight={700}
            tone={delivered === 2 ? row.tone : "on"}
          >
            {copy.stock(stockAfter(delivered, row.useKey))}
          </Label>
        </g>
      ))}
      {ended ? (
        <g>
          <Label x={WIDTH - 10} y={height - 34} anchor="end" size={9.5} mono tone="block">
            {copy.deadLetter(deadLetter.deliveries)}
          </Label>
          <Summary
            y={height - 12}
            tone="probe"
            text={copy.retrySummary(
              retry.withKey.deliveries,
              retry.withoutKey.stockAdded,
              retry.withKey.stockAdded,
            )}
          />
        </g>
      ) : null}
    </Diagram>
  );
}
