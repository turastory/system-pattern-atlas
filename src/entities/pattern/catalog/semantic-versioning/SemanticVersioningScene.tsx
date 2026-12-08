import { COPY } from "@/entities/pattern/catalog/semantic-versioning/copy";
import { RECORDED, type Check } from "@/entities/pattern/catalog/semantic-versioning/recordedRuns";
import {
  BREAKING,
  pickOf,
  RELEASES,
  type SceneId,
} from "@/entities/pattern/catalog/semantic-versioning/simulation";
import {
  chipBox,
  CHOSEN_AT,
  shownCount,
} from "@/entities/pattern/catalog/semantic-versioning/stage";
import { Chip } from "@/entities/pattern/catalog/semantic-versioning/VersionChip";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { toneColor, WIRE, type Tone } from "@/shared/sim/palette";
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
export function SemanticVersioningScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "numbers":
      return <NumbersScene {...props} />;
    case "caret":
    case "mislabel":
    case "major":
      return <PickScene {...props} scene={scene} />;
    case "lock":
      return <LockScene {...props} />;
    case "go":
      return <GoScene {...props} />;
  }
}

function Result({
  copy,
  x,
  y,
  check,
}: {
  readonly copy: Copy;
  readonly x: number;
  readonly y: number;
  readonly check: Check;
}) {
  const tone: Tone = check === "PASS" ? "probe" : "fail";
  return (
    <g>
      <rect
        x={x}
        y={y - 9}
        width={40}
        height={18}
        rx={9}
        fill={toneColor(tone)}
        fillOpacity={0.2}
      />
      <Label x={x + 20} y={y} size={9} weight={700} tone={tone}>
        {check === "PASS" ? copy.pass : copy.fail}
      </Label>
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
    <Label x={RIGHT} y={y} anchor="end" size={10.5} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

/* ---------- Chapter 1: what each part of the number says ---------- */

function NumbersScene({ copy, share, ended }: SceneProps) {
  const shown = shownCount(RELEASES.length, share);
  const height = 150;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={LEFT} y={14} anchor="start" size={9.5} weight={600} tone="on">
        {copy.published}
      </Label>
      {RELEASES.slice(0, shown).map((release, index) => {
        const box = chipBox(index, RELEASES.length, LEFT, RIGHT, 10);
        const tone: Tone | undefined = release.change === "breaking" ? "fail" : undefined;
        return (
          <g key={release.version}>
            <Chip x={box.x} y={28} w={box.w} text={release.version} tone={tone} />
            {release.change ? (
              <g>
                <Label x={box.x + box.w / 2} y={68} size={9} tone="on">
                  {copy.change[release.change]}
                </Label>
                <Label
                  x={box.x + box.w / 2}
                  y={84}
                  size={9}
                  mono
                  weight={700}
                  tone={release.change === "breaking" ? "fail" : "block"}
                >
                  {copy.part[release.change]}
                </Label>
              </g>
            ) : null}
          </g>
        );
      })}
      {ended ? <Summary y={height - 14} tone="block" text={copy.numbersSummary} /> : null}
    </Diagram>
  );
}

/* ---------- Chapters 2 to 4: what ^1.2.0 picks from what is published ---------- */

const SCENARIO = { caret: "major", mislabel: "mislabel", major: "major" } as const;

function PickScene({
  copy,
  share,
  ended,
  scene,
}: SceneProps & { readonly scene: "caret" | "mislabel" | "major" }) {
  const recorded = RECORDED.npm[SCENARIO[scene]];
  const pick = pickOf(recorded);
  const count = pick.published.length;
  const shown = shownCount(count, share);
  const chosenShown = share >= CHOSEN_AT;
  const height = 196;
  const boxes = pick.published.map((_, index) => chipBox(index, count, LEFT, RIGHT, 10));
  const first = boxes[0];
  const last = boxes[pick.inRange.length - 1];
  const chosenIndex = pick.published.indexOf(pick.chosen ?? "");
  const chosenBox = boxes[chosenIndex];
  const showBreak = scene !== "caret";
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={LEFT} y={14} anchor="start" size={9.5} weight={600} tone="on">
        {copy.published}
      </Label>
      {pick.published.slice(0, shown).map((version, index) => {
        const box = boxes[index];
        if (!box) return null;
        const breaking = showBreak && BREAKING.has(version);
        const chosen = chosenShown && version === pick.chosen;
        const tone: Tone | undefined = chosen
          ? recorded.check === "PASS"
            ? "probe"
            : "fail"
          : breaking
            ? "fail"
            : undefined;
        return (
          <g key={version}>
            <Chip x={box.x} y={26} w={box.w} text={version} tone={tone} strong={chosen} />
            {breaking ? (
              <Label x={box.x + box.w / 2} y={60} size={8.5} tone="fail">
                {copy.change.breaking}
              </Label>
            ) : null}
          </g>
        );
      })}
      {shown >= count && first && last ? (
        <g>
          <path
            d={`M ${first.x} 70 V 76 H ${last.x + last.w} V 70`}
            fill="none"
            stroke={WIRE}
            strokeWidth={1.4}
          />
          <Label x={(first.x + last.x + last.w) / 2} y={88} size={9} mono weight={600} tone="on">
            {`${copy.range(pick.range)} (${copy.upper(pick.upper ?? "")})`}
          </Label>
        </g>
      ) : null}
      {chosenShown && chosenBox ? (
        <g>
          <Label x={LEFT} y={112} anchor="start" size={10} mono weight={700} tone="on">
            {copy.chosen(recorded.installed)}
          </Label>
          <Label x={LEFT} y={134} anchor="start" size={9.5} mono tone="on">
            {`${copy.consumer}: ${recorded.out}`}
          </Label>
          <Result copy={copy} x={RIGHT - 40} y={112} check={recorded.check} />
        </g>
      ) : null}
      {ended ? (
        <g>
          {scene === "caret" ? (
            <Label x={LEFT} y={156} anchor="start" size={9} mono tone="on">
              {copy.alsoRanges(RECORDED.tilde.installed, RECORDED.exact.installed)}
            </Label>
          ) : null}
          {scene === "mislabel" ? (
            <Label x={LEFT} y={156} anchor="start" size={9} tone="fail">
              {copy.goLine(RECORDED.goRun.mislabel.afterGet)}
            </Label>
          ) : null}
          {scene === "major" ? (
            <Label x={LEFT} y={156} anchor="start" size={9} tone="probe">
              {copy.repairLine}
            </Label>
          ) : null}
          <Summary
            y={height - 14}
            tone={recorded.check === "PASS" ? "probe" : "fail"}
            text={
              scene === "caret"
                ? copy.caretSummary(recorded.installed)
                : scene === "mislabel"
                  ? copy.mislabelSummary
                  : copy.majorSummary(RECORDED.outdated.latest, RECORDED.outdated.wanted)
            }
          />
        </g>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: the lockfile through npm ci and npm update ---------- */

function LockScene({ copy, share, ended }: SceneProps) {
  const rows = RECORDED.lock;
  const shown = shownCount(rows.length, share * 1.4);
  const height = 184;
  const rowY = (index: number) => 40 + index * 40 + (index > 0 ? 14 : 0);
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={LEFT} y={14} anchor="start" size={9.5} weight={600} tone="on">
        {copy.lockRows}
      </Label>
      {rows.slice(0, shown).map((row, index) => {
        const y = rowY(index);
        const tone: Tone = row.check === "PASS" ? "probe" : "fail";
        return (
          <g key={row.command}>
            <Label x={LEFT} y={y} anchor="start" size={10} mono weight={600} tone="on">
              {row.command}
            </Label>
            <Chip x={150} y={y - 12} w={70} text={row.installed} tone={tone} strong />
            <Result copy={copy} x={RIGHT - 40} y={y} check={row.check} />
          </g>
        );
      })}
      {shown >= 2 ? (
        <g>
          <line
            x1={LEFT}
            y1={rowY(0) + 23}
            x2={RIGHT}
            y2={rowY(0) + 23}
            stroke={WIRE}
            strokeDasharray="3 3"
          />
          <Label x={WIDTH / 2} y={rowY(0) + 31} size={8.5} weight={700} tone="fail">
            {copy.lockPublished}
          </Label>
        </g>
      ) : null}
      {ended ? <Summary y={height - 14} tone="probe" text={copy.lockSummary} /> : null}
    </Diagram>
  );
}

/* ---------- Chapter 6: Go's major version suffix and minimal version selection ---------- */

function GoScene({ copy, share, ended }: SceneProps) {
  const { mislabel, major } = RECORDED.goRun;
  const rows: readonly { readonly cmd: string; readonly out: string; readonly tone: Tone }[] = [
    { cmd: copy.goRows.start, out: mislabel.start, tone: "probe" },
    {
      cmd: copy.goRows.update,
      out: `${mislabel.start} [${mislabel.published.at(-1)}]`,
      tone: "block",
    },
    { cmd: copy.goRows.v1, out: major.versionsV1.join(" "), tone: "probe" },
    { cmd: copy.goRows.v2, out: major.versionsV2.join(" "), tone: "block" },
    { cmd: copy.goRows.nosuffix, out: "", tone: "fail" },
  ];
  const shown = shownCount(rows.length, share * 1.3);
  const height = 204;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={LEFT} y={14} anchor="start" size={9.5} weight={600} tone="on">
        {copy.goTitle}
      </Label>
      {rows.slice(0, shown).map((row, index) => {
        const y = 38 + index * 26;
        return (
          <g key={row.cmd}>
            <Label x={LEFT} y={y} anchor="start" size={8.5} mono tone="on">
              {row.cmd}
            </Label>
            {row.out ? (
              <Label x={196} y={y} anchor="start" size={9} mono weight={700} tone={row.tone}>
                {row.out}
              </Label>
            ) : (
              <Label
                x={LEFT + 12}
                y={y + 16}
                anchor="start"
                size={8.5}
                mono
                weight={700}
                tone="fail"
              >
                {copy.goRefused}
              </Label>
            )}
          </g>
        );
      })}
      {ended ? <Summary y={height - 14} tone="block" text={copy.goSummary} /> : null}
    </Diagram>
  );
}
