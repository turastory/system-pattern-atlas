import { COPY } from "@/entities/pattern/catalog/hyrums-law/copy";
import { CHANGES, CONSUMERS, RECORDED } from "@/entities/pattern/catalog/hyrums-law/recordedRuns";
import {
  breakOf,
  brokenByRelease,
  predicted,
  type SceneId,
} from "@/entities/pattern/catalog/hyrums-law/simulation";
import { landed, logX } from "@/entities/pattern/catalog/hyrums-law/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, STATE, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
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
export function HyrumsLawScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "contract":
      return <ConsumerScene {...props} release={false} />;
    case "release":
      return <ConsumerScene {...props} release />;
    case "population":
      return <PopulationScene {...props} />;
    case "random":
      return <RandomScene {...props} />;
    case "godebug":
      return <GodebugScene {...props} />;
  }
}

function Box({
  x,
  y,
  w,
  h,
  tone,
  fill = ROLE_FILL.worker,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly tone?: "fail" | "probe" | "block";
  readonly fill?: string;
}) {
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={4}
      fill={tone ? STATE[tone].soft : fill}
      stroke={tone ? STATE[tone].strong : INK}
      strokeWidth={tone ? 1.4 : 1}
    />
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
    <Label x={WIDTH - 10} y={y} anchor="end" size={10.5} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

/* ---------- Chapters 1 and 2: the library, its behaviours and its consumers ---------- */

const ROW_Y0 = 46;
const ROW_DY = 34;
const LIB = { x: 12, w: 112 };
const FRAGILE = { x: 148, w: 100 };
const ROBUST = { x: 256, w: 88 };

function ConsumerScene({
  copy,
  share,
  ended,
  release,
}: SceneProps & { readonly release: boolean }) {
  const height = 250;
  const broken = brokenByRelease();
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={LIB.x + LIB.w / 2} y={18} size={9.5} weight={700} mono tone="on">
        {copy.library(release && share >= 0.15 ? "1.4.1" : "1.4.0")}
      </Label>
      <Label x={FRAGILE.x + FRAGILE.w / 2} y={18} size={9} weight={600} tone="on">
        {copy.fragile}
      </Label>
      <Label x={ROBUST.x + ROBUST.w / 2} y={18} size={9} weight={600} tone="on">
        {copy.robust}
      </Label>
      {CHANGES.map((change, row) => {
        const y = ROW_Y0 + row * ROW_DY;
        const changed = release && landed(change, share);
        const [fragile, robust] = [
          CONSUMERS.find((c) => c.relies === change && c.fragile),
          CONSUMERS.find((c) => c.relies === change && !c.fragile),
        ];
        const hit = changed && fragile !== undefined && broken.includes(fragile.name);
        const tagBreak = fragile ? breakOf(change, fragile.name) : undefined;
        return (
          <g key={change}>
            <Box x={LIB.x} y={y - 11} w={LIB.w} h={22} tone={changed ? "block" : undefined} />
            <Label x={LIB.x + LIB.w / 2} y={y} size={8.5} tone="on">
              {copy.change[change]}
            </Label>
            <Box x={FRAGILE.x} y={y - 11} w={FRAGILE.w} h={22} tone={hit ? "fail" : undefined} />
            <Label x={FRAGILE.x + FRAGILE.w / 2} y={y} size={8} mono tone={hit ? "fail" : "on"}>
              {hit && change === "tag-order" && tagBreak
                ? `${tagBreak.failed}/${tagBreak.runs}`
                : (fragile?.name ?? "")}
            </Label>
            <Box x={ROBUST.x} y={y - 11} w={ROBUST.w} h={22} />
            <Label x={ROBUST.x + ROBUST.w / 2} y={y} size={8} mono tone="on">
              {robust?.name ?? ""}
            </Label>
          </g>
        );
      })}
      <Label x={12} y={ROW_Y0 + 5 * ROW_DY + 4} size={9} anchor="start" tone="probe" weight={600}>
        {copy.contract}
      </Label>
      {ended ? (
        <Summary
          y={height - 12}
          tone={release ? "fail" : "probe"}
          text={release ? copy.broken(broken.length) : copy.allServed}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: more users, more behaviours someone relies on ---------- */

function PopulationScene({ copy, share, ended }: SceneProps) {
  const height = 240;
  const { rows, behaviours } = RECORDED.population;
  const left = 46;
  const right = 334;
  const top = 34;
  const bottom = 176;
  const y = (value: number) => bottom - ((bottom - top) * value) / behaviours;
  const curve = Array.from({ length: 51 }, (_, i) => 10 ** (i / 10))
    .map(
      (users, i) => `${i === 0 ? "M" : "L"}${logX(users, left, right)} ${y(predicted(users).mean)}`,
    )
    .join(" ");
  const shown = Math.min(
    rows.length,
    Math.floor(Math.max(0, share - 0.15) / 0.1) + (share >= 0.15 ? 1 : 0),
  );
  const pick = rows[4];
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={left} y={18} size={9} anchor="start" weight={600} tone="on">
        {copy.depended}
      </Label>
      {[0, 20, 40].map((value) => (
        <g key={value}>
          <line x1={left} y1={y(value)} x2={right} y2={y(value)} stroke={WIRE} strokeWidth={0.6} />
          <Label x={left - 6} y={y(value)} size={8.5} anchor="end" mono>
            {value}
          </Label>
        </g>
      ))}
      {copy.usersLabel.map((label, i) => (
        <Label key={label} x={logX(10 ** i, left, right)} y={bottom + 12} size={8.5} mono>
          {label}
        </Label>
      ))}
      <Label x={(left + right) / 2} y={bottom + 28} size={9} tone="on">
        {copy.users}
      </Label>
      <path d={curve} fill="none" stroke={toneColor("probe")} strokeWidth={1.4} />
      {rows.slice(0, shown).map((row) => (
        <circle
          key={row.users}
          cx={logX(row.users, left, right)}
          cy={y(row.depended)}
          r={3.4}
          fill={toneColor("fail")}
        />
      ))}
      <line
        x1={left}
        y1={bottom + 46}
        x2={left + 16}
        y2={bottom + 46}
        stroke={toneColor("probe")}
        strokeWidth={1.4}
      />
      <Label x={left + 21} y={bottom + 46} size={8.5} anchor="start" tone="on">
        {copy.predicted}
      </Label>
      <circle cx={left + 96} cy={bottom + 46} r={3.4} fill={toneColor("fail")} />
      <Label x={left + 103} y={bottom + 46} size={8.5} anchor="start" tone="on">
        {copy.measured}
      </Label>
      {ended && pick ? (
        <Summary
          y={height - 10}
          tone="fail"
          text={copy.populationSummary(copy.usersLabel[4] ?? "", pick.depended, behaviours)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: an order made unpredictable on purpose ---------- */

function RandomScene({ copy, share, ended }: SceneProps) {
  const height = 200;
  const { loops, kitchen, gift, ceramic } = RECORDED.mapOrder;
  const bars = [
    { key: "kitchen", value: kitchen },
    { key: "gift", value: gift },
    { key: "ceramic", value: ceramic },
  ];
  const grow = Math.min(1, Math.max(0, (share - 0.15) / 0.6));
  const tag = breakOf("tag-order", "primary-tag");
  const barX = 84;
  const barMax = 210;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={WIDTH / 2} y={18} size={9.5} weight={600} tone="on">
        {copy.firstKey(loops)}
      </Label>
      {bars.map((bar, i) => {
        const y = 44 + i * 32;
        const w = Math.max(2, (barMax * bar.value * grow) / loops);
        return (
          <g key={bar.key}>
            <Label x={barX - 8} y={y + 7} size={9} anchor="end" mono tone="on">
              {bar.key}
            </Label>
            <rect
              x={barX}
              y={y}
              width={w}
              height={14}
              rx={2}
              fill={toneColor("probe")}
              fillOpacity={0.4}
              stroke={toneColor("probe")}
              strokeWidth={0.8}
            />
            {grow >= 1 ? (
              <Label
                x={barX + w + 6}
                y={y + 7}
                size={9}
                anchor="start"
                mono
                weight={700}
                tone="probe"
              >
                {Math.round(bar.value * grow)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended && tag ? (
        <Summary y={height - 14} tone="fail" text={copy.tagFailed(tag.failed, tag.runs)} />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: a setting to bring the old behaviour back ---------- */

function GodebugScene({ copy, share, ended }: SceneProps) {
  const height = 214;
  const g = RECORDED.godebug;
  const cols = [
    {
      x: 14,
      label: copy.noGodebug,
      list: g.default.defaultGodebug || "(none)",
      out: g.default.recovered,
      tone: "fail" as const,
    },
    {
      x: 182,
      label: copy.withGodebug,
      list: g.panicnil.defaultGodebug,
      out: g.panicnil.recovered,
      tone: "probe" as const,
    },
  ];
  const w = 156;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {cols.map((col, i) => {
        const shownList = share >= 0.25 + i * 0.1;
        const shownOut = share >= 0.5 + i * 0.1;
        return (
          <g key={col.label}>
            <Box x={col.x} y={14} w={w} h={44} fill={ROLE_FILL.store} />
            <Label x={col.x + w / 2} y={28} size={9} mono weight={700} tone="on">
              {`${copy.module}: go 1.26.0`}
            </Label>
            <Label x={col.x + w / 2} y={44} size={9} mono tone="on">
              {col.label}
            </Label>
            <Label x={col.x + w / 2} y={78} size={8.5}>
              {copy.goList}
            </Label>
            {shownList ? (
              <Label x={col.x + w / 2} y={94} size={9.5} mono weight={700} tone="on">
                {col.list}
              </Label>
            ) : null}
            <Label x={col.x + w / 2} y={122} size={8.5}>
              {copy.recovered}
            </Label>
            {shownOut ? (
              <g>
                <Box x={col.x + 6} y={132} w={w - 12} h={24} tone={col.tone} />
                <Label x={col.x + w / 2} y={144} size={9} mono weight={700} tone={col.tone}>
                  {col.out}
                </Label>
              </g>
            ) : null}
          </g>
        );
      })}
      {ended ? <Summary y={height - 14} tone="probe" text={copy.godebugSummary} /> : null}
    </Diagram>
  );
}
