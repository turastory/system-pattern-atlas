import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/repository/copy";
import { DOMAIN_FILES, RECORDED } from "@/entities/pattern/catalog/repository/recordedRuns";
import {
  changed,
  renameCells,
  shapeOf,
  sqlPerDomainFile,
  summaryOf,
  type Approach,
  type FileCell,
  type SceneId,
} from "@/entities/pattern/catalog/repository/simulation";
import { CHANGE_AT, cellTone, gridAt, litCount } from "@/entities/pattern/catalog/repository/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Role, type Tone } from "@/shared/sim/palette";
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
export function RepositoryScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "inline":
      return <InlineScene {...props} />;
    case "renameInline":
      return <RenameInlineScene {...props} />;
    case "repository":
      return <RepositoryRenameScene {...props} />;
    case "fake":
      return <FakeScene {...props} />;
    case "generic":
      return <GenericScene {...props} />;
    case "shaped":
      return <ShapedScene {...props} />;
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

/** "shop/signup.ts" as "signup", "test/checkout.test.ts" as "test". */
const shortName = (file: string) =>
  file.startsWith("test/") ? "test" : (file.split("/")[1] ?? file).replace(/\.ts$/, "");

function FileBox({
  file,
  x,
  y,
  w,
  tone,
  below,
  belowTone = "fail",
}: {
  readonly file: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly tone?: Tone;
  readonly below?: string;
  readonly belowTone?: Tone;
}) {
  return (
    <g>
      <Box x={x} y={y} w={w} h={24} tone={tone}>
        <Label x={x + w / 2} y={y + 12} size={7.5} mono tone="on">
          {shortName(file)}
        </Label>
      </Box>
      {below ? (
        <Label x={x + w / 2} y={y + 35} size={8.5} mono weight={700} tone={belowTone}>
          {below}
        </Label>
      ) : null}
    </g>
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

const rowX = (index: number) => 12 + index * 67;

function SchemaBox({ copy, renamed, y }: { copy: Copy; renamed: boolean; y: number }) {
  return (
    <Box x={96} y={y} w={160} h={28} role="store" tone={renamed ? "block" : undefined}>
      <Label x={176} y={y + 14} size={9} mono weight={700} tone="on">
        {renamed ? copy.schemaAfter : copy.schemaBefore}
      </Label>
    </Box>
  );
}

/* ---------- Chapter 1: every domain file holds SQL ---------- */

function InlineScene({ copy, share, ended }: SceneProps) {
  const counts = sqlPerDomainFile("inline");
  const lit = litCount(DOMAIN_FILES.length, share);
  const height = 176;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={96} y={10} w={160} h={28} role="store">
        <Label x={176} y={24} size={9} mono weight={700} tone="on">
          {copy.db}
        </Label>
      </Box>
      <Label x={12} y={146} anchor="start" size={9.5} weight={600} tone="on">
        {copy.domain}
      </Label>
      {DOMAIN_FILES.map((file, index) => {
        const on = index < lit;
        const x = rowX(index);
        return (
          <g key={file}>
            {on ? (
              <Lane
                points={[
                  [x + 31, 88],
                  [Math.min(Math.max(x + 31, 110), 242), 38],
                ]}
                tone="block"
                weight={1}
                arrow={false}
              />
            ) : null}
            <FileBox
              file={file}
              x={x}
              y={88}
              w={62}
              tone={on ? "block" : undefined}
              below={on ? copy.sqlCount(counts[index] ?? 0) : undefined}
              belowTone="block"
            />
          </g>
        );
      })}
      {ended ? (
        <Summary
          y={height - 14}
          tone="block"
          text={copy.inlineSummary(RECORDED.sql.inline.sites, RECORDED.sql.inline.files)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: the rename touches every domain file ---------- */

function RenameInlineScene({ copy, share, ended }: SceneProps) {
  const cells = renameCells("inline");
  const lit = litCount(cells.length, share);
  const renamed = share >= CHANGE_AT;
  const summary = summaryOf("inline");
  const height = 176;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <SchemaBox copy={copy} renamed={renamed} y={10} />
      {renamed ? (
        <Label x={176} y={52} size={8.5} mono weight={600} tone="block">
          {copy.rename}
        </Label>
      ) : null}
      <Label x={12} y={78} anchor="start" size={9.5} weight={600} tone="on">
        {copy.domain}
      </Label>
      {cells.map((cell, index) => {
        const on = index < lit;
        return (
          <FileBox
            key={cell.file}
            file={cell.file}
            x={12 + index * 56}
            y={88}
            w={52}
            tone={cellTone(changed(cell), on)}
            below={on ? copy.diff(cell.added, cell.removed) : undefined}
          />
        );
      })}
      {ended ? (
        <Summary
          y={height - 14}
          tone="fail"
          text={copy.renameSummary(summary.files, summary.domain, summary.added, summary.removed)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: the same rename behind a repository ---------- */

function RepositoryRenameScene({ copy, share, ended }: SceneProps) {
  const cells = renameCells("repo");
  const lit = litCount(cells.length, share);
  const renamed = share >= CHANGE_AT;
  const summary = summaryOf("repo");
  const domain = cells.filter((cell) => cell.part === "domain");
  const sqlRepo = cells.find((cell) => cell.part === "repository") as FileCell;
  const sqlLit = cells.indexOf(sqlRepo) < lit;
  const height = 272;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={9.5} weight={600} tone="on">
        {copy.domain}
      </Label>
      {domain.map((cell, index) => (
        <FileBox
          key={cell.file}
          file={cell.file}
          x={rowX(index)}
          y={26}
          w={62}
          tone={cellTone(changed(cell), index < lit)}
        />
      ))}
      <Lane
        points={[
          [176, 52],
          [176, 70],
        ]}
        tone="idle"
        weight={1}
      />
      <Box x={96} y={70} w={160} h={26} role="gate">
        <Label x={176} y={83} size={9} mono weight={700} tone="on">
          {copy.repository}
        </Label>
      </Box>
      <path d={`M12 110H${WIDTH - 12}`} stroke={WIRE} strokeWidth={0.8} strokeDasharray="3 3" />
      <Box x={12} y={124} w={160} h={26} tone={cellTone(true, sqlLit)}>
        <Label x={20} y={137} anchor="start" size={8.5} mono tone="on">
          {copy.sqlRepo}
        </Label>
        {sqlLit ? (
          <Label x={166} y={137} anchor="end" size={8.5} mono weight={700} tone="fail">
            {copy.diff(sqlRepo.added, sqlRepo.removed)}
          </Label>
        ) : null}
      </Box>
      <Box x={184} y={124} w={156} h={26} tone={cellTone(false, sqlLit)}>
        <Label x={262} y={137} size={8.5} tone="on">
          {copy.memoryRepo}
        </Label>
      </Box>
      <Lane
        points={[
          [92, 150],
          [176, 196],
        ]}
        tone="idle"
        weight={1}
      />
      <SchemaBox copy={copy} renamed={renamed} y={196} />
      {ended ? (
        <Summary
          y={height - 14}
          tone="probe"
          text={copy.renameSummary(summary.files, summary.domain, summary.added, summary.removed)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: domain tests without a database ---------- */

function FakeScene({ copy, share, ended }: SceneProps) {
  const { tests } = RECORDED;
  const total = tests.repo.noDb.tests;
  const lit = litCount(total * 2, share);
  const height = 196;
  const rows = [
    { label: copy.inlineRow, pass: tests.inline.noDb.pass, offset: 0, y: 64 },
    { label: copy.repoRow, pass: tests.repo.noDb.pass, offset: total, y: 128 },
  ];
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={176} y={16} size={9} mono weight={600} tone="on">
        {copy.blocked}
      </Label>
      {rows.map((row) => (
        <g key={row.label}>
          <Label x={12} y={row.y - 14} anchor="start" size={9.5} weight={600} tone="on">
            {row.label}
          </Label>
          {DOMAIN_FILES.map((file, index) => {
            const on = row.offset + index < lit;
            const passed = index < row.pass;
            return (
              <FileBox
                key={file}
                file={file}
                x={rowX(index)}
                y={row.y}
                w={62}
                tone={on ? (passed ? "probe" : "fail") : undefined}
              />
            );
          })}
        </g>
      ))}
      {ended ? (
        <Summary
          y={height - 14}
          tone="probe"
          text={copy.fakeSummary(tests.inline.noDb.pass, tests.repo.noDb.pass, total)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapters 5 and 6: one screen, counted with a query log ---------- */

function StatementGrid({
  count,
  shown,
  origin,
  tone,
}: {
  readonly count: number;
  readonly shown: number;
  readonly origin: readonly [number, number];
  readonly tone: Tone;
}) {
  return (
    <g>
      {Array.from({ length: count }, (_, index) => {
        const [x, y] = gridAt(index, 17, origin, 12);
        const on = index < shown;
        return (
          <rect
            key={index}
            x={x}
            y={y}
            width={9}
            height={9}
            rx={1.5}
            fill={on ? toneColor(tone) : ROLE_FILL.worker}
            fillOpacity={on ? 0.35 : 1}
            stroke={on ? toneColor(tone) : WIRE}
            strokeWidth={0.8}
          />
        );
      })}
    </g>
  );
}

function GenericScene({ copy, share, ended }: SceneProps) {
  const { shape } = RECORDED;
  const shown = litCount(shape.generic.statements, share);
  // The first statement is findAll, which returns every order; each later one returns one row.
  const rows = shown === 0 ? 0 : shape.orders + (shown - 1);
  const height = 176;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={9.5} weight={600} tone="on">
        {copy.genericCalls}
      </Label>
      <StatementGrid count={shape.generic.statements} shown={shown} origin={[74, 34]} tone="fail" />
      <Label x={12} y={98} anchor="start" size={10} mono tone="on">
        {copy.statements(shown)}
      </Label>
      <Label x={WIDTH - 12} y={98} anchor="end" size={10} mono tone="on">
        {copy.rows(rows)}
      </Label>
      {ended ? (
        <Summary
          y={height - 14}
          tone="fail"
          text={copy.genericSummary(shape.generic.statements, shape.generic.rows, shape.page)}
        />
      ) : null}
    </Diagram>
  );
}

function ShapedScene({ copy, share, ended }: SceneProps) {
  const approaches: { id: Approach; tone: Tone; y: number }[] = [
    { id: "generic", tone: "fail", y: 18 },
    { id: "batched", tone: "block", y: 78 },
    { id: "shaped", tone: "probe", y: 112 },
  ];
  const total = approaches.reduce((sum, a) => sum + shapeOf(a.id).statements, 0);
  let lit = litCount(total, share);
  const height = 172;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {approaches.map((approach) => {
        const { statements, rows } = shapeOf(approach.id);
        const shown = Math.min(statements, lit);
        lit -= shown;
        return (
          <g key={approach.id}>
            <Label x={12} y={approach.y + 4} anchor="start" size={9} weight={600} tone="on">
              {copy.approach[approach.id]}
            </Label>
            <StatementGrid
              count={statements}
              shown={shown}
              origin={[84, approach.y]}
              tone={approach.tone}
            />
            {shown === statements ? (
              <Label x={WIDTH - 12} y={approach.y + 4} anchor="end" size={8.5} mono tone="on">
                {copy.rows(rows)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <Summary
          y={height - 14}
          tone="probe"
          text={copy.shapedSummary(
            shapeOf("generic").statements,
            shapeOf("batched").statements,
            shapeOf("shaped").statements,
          )}
        />
      ) : null}
    </Diagram>
  );
}
