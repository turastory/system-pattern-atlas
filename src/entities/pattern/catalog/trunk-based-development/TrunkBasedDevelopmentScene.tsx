import { COPY } from "@/entities/pattern/catalog/trunk-based-development/copy";
import {
  ABSTRACTION_STEPS,
  APPLY_DAY,
  CAP_DAY,
  CLEANUP,
  commitDays,
  DAYS,
  DEVS,
  FLAG_REF_COUNT,
  FLAG_REFS,
  merges,
  probes,
  SUMMARY,
  won,
  type Mode,
  type SceneId,
} from "@/entities/pattern/catalog/trunk-based-development/simulation";
import { dayAt, dayX } from "@/entities/pattern/catalog/trunk-based-development/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_400;
const HOLD_MS = 2_400;

type Copy = (typeof COPY)[keyof typeof COPY];
interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

/** One chapter's scene, looping with no controls. */
export function TrunkBasedDevelopmentScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "feature":
      return <LanesScene {...props} mode="feature" />;
    case "trunk":
      return <LanesScene {...props} mode="trunk" />;
    case "flag":
      return <FlagScene {...props} />;
    case "abstraction":
      return <AbstractionScene {...props} />;
    case "cost":
      return <CostScene {...props} />;
  }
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
    <Label x={WIDTH - 10} y={y} anchor="end" size={11} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

/* ---------- Chapters 1 and 2: the same week on feature branches or on trunk ---------- */

const X0 = 58;
const X1 = WIDTH - 24;

function LanesScene({ copy, share, ended, mode }: SceneProps & { readonly mode: Mode }) {
  const day = dayAt(share);
  const laneY = (index: number) => 50 + index * 30;
  const mainY = laneY(DEVS.length) + 8;
  const height = 212;
  const summary = SUMMARY[mode];
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={9.5} weight={700} tone="block">
        {mode === "feature" ? copy.featureMode : copy.trunkMode}
      </Label>
      {DAYS.map((d) => (
        <Label key={d} x={dayX(d, X0, X1)} y={30} size={8.5} tone={d < day ? "on" : "idle"}>
          {copy.day(d)}
        </Label>
      ))}
      {DEVS.map((dev, index) => (
        <g key={dev}>
          <Label x={12} y={laneY(index)} anchor="start" size={9} mono weight={600} tone="on">
            {dev}
          </Label>
          <line
            x1={X0 - 12}
            y1={laneY(index)}
            x2={X1}
            y2={laneY(index)}
            stroke={WIRE}
            strokeWidth={0.6}
          />
        </g>
      ))}
      <Label x={12} y={mainY} anchor="start" size={9} mono weight={700} tone="on">
        {copy.main}
      </Label>
      <line x1={X0 - 12} y1={mainY} x2={X1} y2={mainY} stroke={INK} strokeWidth={1.4} />
      {merges(mode).map((merge) => {
        const index = DEVS.indexOf(merge.dev);
        const y = laneY(index);
        const days = commitDays(merge).filter((d) => d < day);
        if (days.length === 0) return null;
        const merged = merge.day < day;
        const conflicted = merge.conflictLines > 0;
        const mergeX = dayX(merge.day, X0, X1) + 9;
        const first = dayX(days[0]!, X0, X1) - 9;
        const last = merged ? mergeX : dayX(days.at(-1)!, X0, X1) - 9;
        const long = merge.commits > 1;
        return (
          <g key={merge.branch}>
            <line
              x1={first}
              y1={y}
              x2={last}
              y2={y}
              stroke={toneColor(long ? "block" : "probe")}
              strokeWidth={long ? 2.4 : 1.2}
              strokeOpacity={0.7}
            />
            {days.map((d) => (
              <circle
                key={d}
                cx={dayX(d, X0, X1) - 9}
                cy={y}
                r={3.6}
                fill={toneColor("probe")}
                fillOpacity={0.35}
                stroke={toneColor("probe")}
              />
            ))}
            {merged ? (
              <g>
                <line
                  x1={mergeX}
                  y1={y}
                  x2={mergeX}
                  y2={mainY}
                  stroke={toneColor(conflicted ? "fail" : "probe")}
                  strokeWidth={conflicted ? 1.8 : 0.9}
                />
                <circle cx={mergeX} cy={mainY} r={3} fill={toneColor(conflicted ? "fail" : "on")} />
                {long ? (
                  <Label
                    x={mergeX - 6}
                    y={y - 9}
                    anchor="end"
                    size={8}
                    mono
                    weight={700}
                    tone="block"
                  >
                    {copy.age(merge.ageHours)}
                  </Label>
                ) : null}
              </g>
            ) : null}
          </g>
        );
      })}
      {mode === "feature"
        ? merges(mode)
            .filter((m) => m.day < day && m.commits > 1)
            .map((m, i) => (
              <Label
                key={m.branch}
                x={12}
                y={mainY + 18 + i * 13}
                anchor="start"
                size={8.5}
                tone="fail"
              >
                {`${m.branch}: ${copy.ageFail}${m.conflictLines > 0 ? `, ${copy.lines(m.conflictLines)}` : ""}`}
              </Label>
            ))
        : null}
      {ended ? (
        <Summary
          y={height - 10}
          tone={mode === "feature" ? "fail" : "probe"}
          text={
            mode === "feature"
              ? copy.featureSummary(summary.merges, summary.conflictedMerges, summary.conflictLines)
              : copy.trunkSummary(summary.merges, summary.maxAgeHours)
          }
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: the flag keeps the unfinished coupon off ---------- */

function FlagScene({ copy, share, ended }: SceneProps) {
  const day = dayAt(share);
  const rowOff = 70;
  const rowOn = 120;
  const height = 196;
  const colX = (d: number) => dayX(d, 82, WIDTH - 10);
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={9.5} weight={700} tone="block">
        {copy.probeTitle}
      </Label>
      {DAYS.map((d) => (
        <Label key={d} x={colX(d)} y={40} size={8.5} tone={d < day ? "on" : "idle"}>
          {copy.day(d)}
        </Label>
      ))}
      <Label x={12} y={rowOff} anchor="start" size={9} weight={700} tone="on">
        {copy.flagOff}
      </Label>
      <Label x={12} y={rowOn} anchor="start" size={9} weight={700} tone="on">
        {copy.flagOn}
      </Label>
      {probes("trunk")
        .filter((p) => p.day < day)
        .map((p) => {
          const early = p.day >= APPLY_DAY && p.day < CAP_DAY;
          const onTone: Tone = early ? "fail" : p.on.total === p.off.total ? "on" : "probe";
          return (
            <g key={p.day}>
              <rect
                x={colX(p.day) - 25}
                y={rowOff - 11}
                width={50}
                height={22}
                rx={4}
                fill={ROLE_FILL.service}
                stroke={WIRE}
              />
              <Label x={colX(p.day)} y={rowOff} size={9.5} mono weight={700} tone="on">
                {won(p.off.total)}
              </Label>
              <rect
                x={colX(p.day) - 25}
                y={rowOn - 11}
                width={50}
                height={22}
                rx={4}
                fill={early ? toneColor("fail") : ROLE_FILL.client}
                fillOpacity={early ? 0.18 : 1}
                stroke={early ? toneColor("fail") : WIRE}
              />
              <Label x={colX(p.day)} y={rowOn} size={9.5} mono weight={700} tone={onTone}>
                {won(p.on.total)}
              </Label>
              {early ? (
                <Label x={colX(p.day)} y={rowOn + 20} size={8} tone="fail">
                  {copy.noCap}
                </Label>
              ) : null}
            </g>
          );
        })}
      {ended ? <Summary y={height - 12} tone="probe" text={copy.flagSummary} /> : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: branch by abstraction, one step a day ---------- */

function AbstractionScene({ copy, share, ended }: SceneProps) {
  const shown = Math.min(4, Math.floor(share * 4.4));
  const height = 222;
  const colW = (WIDTH - 20) / 4;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {ABSTRACTION_STEPS.map((step, i) => {
        if (i >= shown && !ended) return null;
        const cx = 10 + colW * i + colW / 2;
        const line = i <= 1 ? "on" : i === 2 ? "idle" : null;
        const bulk = i === 0 ? null : i === 1 ? "idle" : "on";
        const box = (y: number, label: string, state: "on" | "idle" | null, key: string) =>
          state === null ? null : (
            <g key={key}>
              <rect
                x={cx - 34}
                y={y}
                width={68}
                height={20}
                rx={4}
                fill={state === "on" ? ROLE_FILL.service : ROLE_FILL.worker}
                stroke={state === "on" ? INK : WIRE}
                strokeDasharray={state === "on" ? undefined : "3 2"}
              />
              <Label x={cx} y={y + 10} size={8} mono tone={state === "on" ? "on" : "idle"}>
                {label}
              </Label>
            </g>
          );
        return (
          <g key={step.day}>
            <Label x={cx} y={16} size={8.5} weight={700} tone="on">
              {copy.day(step.day)}
            </Label>
            <Label x={cx} y={32} size={7.6} tone="block">
              {copy.steps[i]}
            </Label>
            <rect
              x={cx - 34}
              y={48}
              width={68}
              height={20}
              rx={4}
              fill={ROLE_FILL.gate}
              stroke={INK}
            />
            <Label x={cx} y={58} size={8} mono tone="on">
              Total
            </Label>
            <line x1={cx} y1={68} x2={cx} y2={82} stroke={INK} strokeWidth={0.8} />
            {box(82, "Pricer", "on", "pricer")}
            {box(118, "linePricer", line, "line")}
            {box(148, "bulkPricer", bulk, "bulk")}
            <Label x={cx} y={182} size={8} mono tone="on">
              {copy.lineCount(step.divergence.branchLines)}
            </Label>
            <Label x={cx} y={196} size={7.6} tone="probe">
              {step.test.ok ? copy.testsGreen : ""}
            </Label>
          </g>
        );
      })}
      {ended ? <Summary y={height - 8} tone="probe" text={copy.bbaSummary} /> : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: what merging every day costs ---------- */

function CostScene({ copy, share, ended }: SceneProps) {
  const grow = Math.min(1, share * 1.4);
  const height = 190;
  const x0 = 96;
  const scale = (WIDTH - x0 - 70) / Math.max(SUMMARY.trunk.merges, FLAG_REF_COUNT);
  const bar = (y: number, label: string, value: number, tone: Tone, text: string) => (
    <g key={label}>
      <Label x={x0 - 8} y={y} anchor="end" size={8.5} tone="on">
        {label}
      </Label>
      <rect
        x={x0}
        y={y - 7}
        width={Math.max(1, value * scale * grow)}
        height={14}
        rx={3}
        fill={toneColor(tone)}
        fillOpacity={0.5}
      />
      <Label
        x={x0 + value * scale * grow + 6}
        y={y}
        anchor="start"
        size={9}
        mono
        weight={700}
        tone={tone}
      >
        {text}
      </Label>
    </g>
  );
  const files = FLAG_REFS.length;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={9.5} weight={700} tone="block">
        {copy.merges}
      </Label>
      {bar(40, copy.feature, SUMMARY.feature.merges, "on", String(SUMMARY.feature.merges))}
      {bar(62, copy.trunk, SUMMARY.trunk.merges, "block", String(SUMMARY.trunk.merges))}
      <Label x={12} y={100} anchor="start" size={9.5} weight={700} tone="block">
        {copy.flagRefs}
      </Label>
      {bar(124, copy.day(5), FLAG_REF_COUNT, "block", copy.refsIn(FLAG_REF_COUNT, files))}
      {bar(146, copy.day(6), 0, "probe", "0")}
      {ended ? (
        <Summary
          y={height - 10}
          tone="probe"
          text={copy.afterCleanup(CLEANUP.divergence.branchLines)}
        />
      ) : null}
    </Diagram>
  );
}
