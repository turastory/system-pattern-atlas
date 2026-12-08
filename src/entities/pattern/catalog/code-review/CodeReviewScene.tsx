import { COPY } from "@/entities/pattern/catalog/code-review/copy";
import { RECORDED, STEPS } from "@/entities/pattern/catalog/code-review/recordedRuns";
import {
  COMMENTS,
  GATE_STATES,
  gateOf,
  RULES,
  sizeOf,
  type SceneId,
} from "@/entities/pattern/catalog/code-review/simulation";
import { rowLayout, shownCount, teamFill } from "@/entities/pattern/catalog/code-review/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LEFT = 12;
const RIGHT = WIDTH - 12;
const LOOP_MS = 6_000;
const HOLD_MS = 2_500;

type Copy = (typeof COPY)[keyof typeof COPY];
interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

/** One chapter's scene, looping with no controls. */
export function CodeReviewScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "review":
      return <ReviewScene {...props} />;
    case "big":
      return <BigScene {...props} />;
    case "small":
      return <SmallScene {...props} />;
    case "owners":
      return <OwnersScene {...props} />;
    case "gate":
      return <GateScene {...props} />;
    case "checks":
      return <ChecksScene {...props} />;
  }
}

function Title({ text }: { readonly text: string }) {
  return (
    <Label x={LEFT} y={14} anchor="start" size={9.5} weight={600} tone="on">
      {text}
    </Label>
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
    <Label x={RIGHT} y={y} anchor="end" size={10.5} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

function Badge({
  x,
  y,
  text,
  tone,
}: {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly tone: Tone;
}) {
  const w = 64;
  return (
    <g>
      <rect
        x={x - w}
        y={y - 9}
        width={w}
        height={18}
        rx={9}
        fill={toneColor(tone)}
        fillOpacity={0.2}
      />
      <Label x={x - w / 2} y={y} size={9} weight={700} tone={tone}>
        {text}
      </Label>
    </g>
  );
}

function Bar({
  x,
  y,
  w,
  h = 11,
  owner,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h?: number;
  readonly owner: string;
}) {
  return (
    <rect
      x={x}
      y={y}
      width={Math.max(1, w)}
      height={h}
      rx={2}
      fill={teamFill(owner)}
      stroke={INK}
      strokeWidth={0.8}
    />
  );
}

/* ---------- Chapter 1: what review comments were about ---------- */

function ReviewScene({ copy, share, ended }: SceneProps) {
  const rows = [
    { key: "codeImprovement", value: COMMENTS.codeImprovement, tone: "block" },
    { key: "defect", value: COMMENTS.defect, tone: "fail" },
    { key: "knowledgeTransfer", value: COMMENTS.knowledgeTransfer, tone: "probe" },
  ] as const;
  const shown = shownCount(rows.length, share);
  const height = 150;
  const barX = 120;
  const scale = 170 / COMMENTS.codeImprovement;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Title text={copy.commentsTitle} />
      {rows.slice(0, shown).map((row, index) => {
        const y = 36 + index * 28;
        const w = row.value * scale;
        const percent = Math.round((row.value / COMMENTS.total) * 100);
        return (
          <g key={row.key}>
            <Label x={LEFT} y={y + 6} anchor="start" size={9} tone="on">
              {copy.comments[row.key]}
            </Label>
            <rect
              x={barX}
              y={y}
              width={w}
              height={12}
              rx={2}
              fill={toneColor(row.tone)}
              fillOpacity={0.35}
              stroke={toneColor(row.tone)}
            />
            <Label
              x={barX + w + 6}
              y={y + 6}
              anchor="start"
              size={9}
              mono
              weight={700}
              tone={row.tone}
            >
              {`${row.value} (${percent}%)`}
            </Label>
          </g>
        );
      })}
      {ended ? <Summary y={height - 14} tone="fail" text={copy.commentsSummary} /> : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: one big pull request ---------- */

function Legend({ owners, y }: { readonly owners: readonly string[]; readonly y: number }) {
  const widths = owners.map((owner) => owner.length * 4.6 + 12);
  const lefts = rowLayout(widths, LEFT, 6);
  return (
    <g>
      {owners.map((owner, i) => {
        const at = lefts[i] ?? LEFT;
        const w = widths[i] ?? 0;
        return (
          <g key={owner}>
            <rect
              x={at}
              y={y - 8}
              width={w}
              height={16}
              rx={3}
              fill={teamFill(owner)}
              stroke={INK}
              strokeWidth={0.6}
            />
            <Label x={at + w / 2} y={y} size={7.5} mono tone="on">
              {owner}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

function BigScene({ copy, share, ended }: SceneProps) {
  const { files } = RECORDED.big;
  const size = sizeOf("big");
  const shown = shownCount(files.length, share);
  const height = 234;
  const barX = 168;
  const scale = 2.3;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Title text={copy.bigTitle} />
      {files.slice(0, shown).map((d, index) => {
        const y = 28 + index * 17;
        const w = (d.added + d.removed) * scale;
        return (
          <g key={d.file}>
            <Label x={LEFT} y={y + 5.5} anchor="start" size={7.5} mono tone="on">
              {d.file}
            </Label>
            <Bar x={barX} y={y} w={w} owner={d.owner} />
            <Label x={barX + w + 5} y={y + 5.5} anchor="start" size={7.5} mono tone="on">
              {d.added + d.removed}
            </Label>
          </g>
        );
      })}
      {shown >= files.length ? <Legend owners={size.owners} y={190} /> : null}
      {ended ? (
        <Summary
          y={height - 12}
          tone="block"
          text={copy.bigSummary(size.lines, size.owners.length)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: five small pull requests ---------- */

function SmallScene({ copy, share, ended }: SceneProps) {
  const sizes = STEPS.map(sizeOf);
  const shown = shownCount(sizes.length, share);
  const height = 214;
  const barX = 96;
  const scale = 1.4;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Title text={copy.smallTitle} />
      {sizes.slice(0, shown).map((pr, index) => {
        const y = 32 + index * 26;
        const owner = pr.owners[0] ?? "";
        const w = pr.lines * scale;
        return (
          <g key={pr.name}>
            <Label x={LEFT} y={y + 6} anchor="start" size={9} tone="on">
              {`${index + 1}. ${copy.step[pr.name as keyof Copy["step"]]}`}
            </Label>
            <Bar x={barX} y={y} w={w} h={12} owner={owner} />
            <Label x={barX + w + 5} y={y + 6} anchor="start" size={8} mono tone="on">
              {copy.lines(pr.lines)}
            </Label>
            <Label x={RIGHT} y={y + 6} anchor="end" size={8} mono tone="on">
              {owner}
            </Label>
          </g>
        );
      })}
      {ended ? (
        <g>
          <Label x={LEFT} y={176} anchor="start" size={9} weight={600} tone="probe">
            {copy.testPass}
          </Label>
          <Summary y={height - 12} tone="probe" text={copy.smallSummary} />
        </g>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: CODEOWNERS routing ---------- */

const ROUTED = [
  "billing/refund.go",
  "api/refund.go",
  "db/migrations/0007_refunds.sql",
  "web/src/RefundButton.tsx",
  "docs/refunds.md",
] as const;

function OwnersScene({ copy, share, ended }: SceneProps) {
  const shown = shownCount(ROUTED.length, share);
  const height = 212;
  const ruleX = 200;
  const rowY = (index: number) => 36 + index * 22;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={ruleX} y={14} anchor="start" size={9.5} weight={600} tone="on">
        {copy.codeownersTitle}
      </Label>
      {RULES.map((rule, index) => (
        <g key={rule.pattern}>
          <rect
            x={ruleX - 4}
            y={rowY(index) - 9}
            width={RIGHT - ruleX + 4}
            height={18}
            rx={3}
            fill={teamFill(rule.owners[0] ?? "")}
            stroke={WIRE}
            strokeWidth={0.6}
          />
          <Label x={ruleX} y={rowY(index)} anchor="start" size={8} mono tone="on">
            {rule.pattern}
          </Label>
          <Label x={RIGHT - 4} y={rowY(index)} anchor="end" size={7.5} mono tone="on">
            {rule.owners.join(" ")}
          </Label>
        </g>
      ))}
      {ROUTED.slice(0, shown).map((file) => {
        const index = RULES.findLastIndex((rule) =>
          rule.owners.every(
            (owner) => RECORDED.big.files.find((d) => d.file === file)?.owner === owner,
          ),
        );
        const y = rowY(index);
        return (
          <g key={file}>
            <Label x={LEFT} y={y} anchor="start" size={7.5} mono tone="on">
              {file}
            </Label>
            <line
              x1={LEFT + file.length * 4.5 + 4}
              y1={y}
              x2={ruleX - 6}
              y2={y}
              stroke={INK}
              strokeWidth={1}
              strokeDasharray="2 2"
            />
          </g>
        );
      })}
      {ended ? (
        <g>
          <Label x={LEFT} y={170} anchor="start" size={9} tone="on">
            {copy.lastMatch}
          </Label>
          <Summary
            y={height - 12}
            tone="probe"
            text={copy.ownersSummary(RECORDED.big.files.length)}
          />
        </g>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: the merge gate (a model of GitHub's documented rule) ---------- */

function GateScene({ copy, share, ended }: SceneProps) {
  const shown = shownCount(GATE_STATES.length, share);
  const height = 176;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Title text={copy.gateTitle} />
      {GATE_STATES.slice(0, shown).map((state, index) => {
        const y = 40 + index * 28;
        const blockers = gateOf(state);
        return (
          <g key={state}>
            <Label x={LEFT} y={y} anchor="start" size={9.5} tone="on">
              {copy.gate[state]}
            </Label>
            <Badge
              x={RIGHT}
              y={y}
              tone={blockers.length === 0 ? "probe" : "fail"}
              text={blockers.length === 0 ? copy.mergeable : copy.blocked(blockers.length)}
            />
          </g>
        );
      })}
      {ended ? <Summary y={height - 12} tone="block" text={copy.gateSummary} /> : null}
    </Diagram>
  );
}

/* ---------- Chapter 6: what machines check before people ---------- */

function ChecksScene({ copy, share, ended }: SceneProps) {
  const rows = [
    { text: copy.checkRows.vet, ok: true },
    { text: copy.checkRows.test, ok: true },
    { text: copy.checkRows.status, ok: true },
    { text: copy.checkRows.schema, ok: RECORDED.ruleset.errors === "none" },
    { text: copy.checkRows.typo, ok: false },
  ];
  const shown = shownCount(rows.length, share);
  const height = 196;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Title text={copy.checksTitle} />
      {rows.slice(0, shown).map((row, index) => {
        const y = 38 + index * 26;
        return (
          <g key={row.text}>
            <Label x={LEFT} y={y} anchor="start" size={8.5} mono tone="on">
              {row.text}
            </Label>
            <Badge
              x={RIGHT}
              y={y}
              tone={row.ok ? "probe" : "block"}
              text={row.ok ? copy.pass : copy.rejected}
            />
          </g>
        );
      })}
      {ended ? <Summary y={height - 12} tone="probe" text={copy.checksSummary} /> : null}
    </Diagram>
  );
}
