import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/contract-testing/copy";
import {
  FAILED,
  RECORDED,
  RELEASES,
  type Suite,
} from "@/entities/pattern/catalog/contract-testing/recordedRuns";
import {
  coverage,
  passed,
  verifiedBy,
  type SceneId,
} from "@/entities/pattern/catalog/contract-testing/simulation";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, type Role, type Tone } from "@/shared/sim/palette";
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
export function ContractTestingScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "stub":
      return <StubScene {...props} />;
    case "real":
      return <RealScene {...props} />;
    case "stubcheck":
      return <StubCheckScene {...props} />;
    case "pact":
      return <PactScene {...props} />;
    case "gap":
      return <GapScene {...props} />;
  }
}

function Box({
  x,
  y,
  w,
  name,
  role = "service",
  tone,
  dashed = false,
  children,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly name: string;
  readonly role?: Role;
  readonly tone?: Tone;
  readonly dashed?: boolean;
  readonly children?: ReactNode;
}) {
  const state = tone === "fail" || tone === "block" || tone === "probe";
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={24}
        rx={5}
        fill={state ? toneColor(tone) : ROLE_FILL[role]}
        fillOpacity={state ? 0.16 : 1}
        stroke={state ? toneColor(tone) : INK}
        strokeWidth={state ? 1.5 : 1}
        strokeDasharray={dashed ? "4 3" : undefined}
      />
      <Label x={x + w / 2} y={y + 12} size={8.5} mono tone="on">
        {name}
      </Label>
      {children}
    </g>
  );
}

/** One result row: a suite name on the left, its outcome on the right. */
function Row({
  y,
  name,
  text,
  ok,
}: {
  readonly y: number;
  readonly name: string;
  readonly text: string;
  readonly ok: boolean;
}) {
  return (
    <g>
      <rect
        x={10}
        y={y - 7}
        width={6}
        height={14}
        rx={1.5}
        fill={toneColor(ok ? "probe" : "fail")}
      />
      <Label x={22} y={y} anchor="start" size={9}>
        {name}
      </Label>
      <Label x={WIDTH - 10} y={y} anchor="end" size={9} mono weight={700} tone={ok ? "on" : "fail"}>
        {text}
      </Label>
    </g>
  );
}

function suiteText(copy: Copy, release: (typeof RELEASES)[number], suite: Suite) {
  const total = RECORDED.tests[suite];
  const failed = FAILED[release][suite];
  return failed ? copy.failCount(failed, total) : copy.passCount(total, total);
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
    <Label x={WIDTH - 10} y={y} anchor="end" size={10} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

const LEFT = 10;
const RIGHT = WIDTH - 10 - 96;
const lane = (y: number) =>
  [
    [LEFT + 86, y],
    [RIGHT, y],
  ] as const;

/* ---------- Chapter 1: both teams' suites pass with a hand-written stub ---------- */

function StubScene({ copy, share, ended }: SceneProps) {
  const height = 168;
  const t = (share * 2) % 1;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={LEFT} y={10} w={86} name={copy.web} role="client" />
      <Box x={RIGHT} y={10} w={96} name={copy.stub} role="worker" dashed />
      <Lane points={lane(22)} tone="on" />
      {share < 0.5 ? <Packet points={lane(22)} t={t} r={4} /> : null}
      <Box x={RIGHT} y={46} w={96} name={copy.api("v2")} />
      <Label x={RIGHT - 6} y={58} anchor="end" size={8} mono tone="block">
        amountCents
      </Label>
      {share > 0.25 ? (
        <Row y={94} name={copy.providerUnit} text={suiteText(copy, "v2", "provider_unit")} ok />
      ) : null}
      {share > 0.45 ? (
        <Row y={114} name={copy.consumerStub} text={suiteText(copy, "v2", "consumer_stub")} ok />
      ) : null}
      {ended ? (
        <Summary
          y={height - 16}
          tone="fail"
          text={`${copy.realCall}: ${copy.shows(RECORDED.realGet.v2)}`}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: the real call against v2 ---------- */

function RealScene({ copy, share, ended }: SceneProps) {
  const height = 150;
  const back = share > 0.5;
  const t = back ? 1 - (share - 0.5) * 2 : share * 2;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box
        x={LEFT}
        y={10}
        w={86}
        name={copy.web}
        role="client"
        tone={back && t < 0.05 ? "fail" : undefined}
      />
      <Box x={RIGHT} y={10} w={96} name={copy.api("v2")} />
      <Lane points={lane(22)} tone="on" />
      {t > 0.02 && t < 0.98 ? (
        <Packet points={lane(22)} t={t} r={5} tone={back ? "fail" : "on"} />
      ) : null}
      {back ? (
        <Label x={WIDTH / 2} y={44} size={8} mono tone="fail">
          {copy.missing("totalCents")}
        </Label>
      ) : null}
      <Label x={LEFT} y={70} anchor="start" size={9} tone="block">
        {copy.bothUp}
      </Label>
      {ended ? (
        <g>
          <Row y={98} name={copy.realCall} text={suiteText(copy, "v2", "real_call")} ok={false} />
          <Summary y={height - 16} tone="fail" text={copy.shows(RECORDED.realGet.v2)} />
        </g>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: Fowler's contract test, stub against the running provider ---------- */

const STUB_KEYS = ["id", "totalCents", "currency"] as const;
const V2_KEYS = ["id", "amountCents", "currency", "status", "createdAt"] as const;

function StubCheckScene({ copy, share, ended }: SceneProps) {
  const height = 176;
  const shown = Math.min(STUB_KEYS.length, Math.floor(share * 1.6 * STUB_KEYS.length));
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={LEFT} y={10} w={96} name={copy.stub} role="worker" dashed />
      <Box x={RIGHT} y={10} w={96} name={copy.api("v2")}>
        <Label x={RIGHT + 48} y={44} size={8} tone="idle">
          {copy.deployed}
        </Label>
      </Box>
      {STUB_KEYS.slice(0, shown).map((key, i) => {
        const found = (V2_KEYS as readonly string[]).includes(key);
        return (
          <g key={key}>
            <Label x={LEFT + 4} y={62 + i * 16} anchor="start" size={8.5} mono tone="on">
              {key}
            </Label>
            <Label
              x={RIGHT + 4}
              y={62 + i * 16}
              anchor="start"
              size={8.5}
              mono
              tone={found ? "on" : "fail"}
            >
              {found ? key : copy.missing(key)}
            </Label>
          </g>
        );
      })}
      {share > 0.7 ? (
        <Label x={LEFT} y={124} anchor="start" size={9} tone="block">
          {copy.afterDeploy}
        </Label>
      ) : null}
      {ended ? (
        <Summary
          y={height - 16}
          tone="fail"
          text={`${copy.stubCheck}: v2 ${suiteText(copy, "v2", "stub_check")}, v4 ${suiteText(copy, "v4", "stub_check")}`}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: the pact file verified in order-api's build ---------- */

function PactScene({ copy, share, ended }: SceneProps) {
  const height = 186;
  const fileT = Math.min(1, share / 0.3);
  const verified = verifiedBy(Math.max(0, (share - 0.3) / 0.6));
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={LEFT} y={10} w={86} name={copy.web} role="client" />
      <Box x={RIGHT} y={10} w={96} name={copy.build} role="gate" />
      <g>
        <rect
          x={LEFT + 86 + fileT * (RIGHT - LEFT - 86 - 50)}
          y={14}
          width={50}
          height={16}
          rx={2}
          fill={ROLE_FILL.store}
          stroke={INK}
        />
        <Label x={LEFT + 111 + fileT * (RIGHT - LEFT - 86 - 50)} y={22} size={7.5} mono tone="on">
          {copy.pactFile}
        </Label>
      </g>
      <Label x={LEFT} y={50} anchor="start" size={8} mono tone="idle">
        {copy.fields(RECORDED.pactFile.fields.join(", "))}
      </Label>
      {RELEASES.map((release, i) => {
        const done = verified.includes(release);
        const ok = passed(release, "pact_verify");
        const x = LEFT + i * 84;
        return (
          <g key={release}>
            <rect
              x={x}
              y={68}
              width={74}
              height={26}
              rx={4}
              fill={done ? toneColor(ok ? "probe" : "fail") : ROLE_FILL.service}
              fillOpacity={done ? 0.2 : 1}
              stroke={done ? toneColor(ok ? "probe" : "fail") : INK}
              strokeOpacity={done ? 1 : 0.35}
            />
            <Label x={x + 37} y={81} size={9} mono tone={done ? (ok ? "on" : "fail") : "idle"}>
              {done ? `${release} ${ok ? "OK" : "FAIL"}` : release}
            </Label>
          </g>
        );
      })}
      {verified.includes("v2") ? (
        <g>
          <Label x={LEFT} y={114} anchor="start" size={7.5} mono tone="fail">
            {RECORDED.mismatch}
          </Label>
          <Label x={LEFT} y={132} anchor="start" size={8} tone="idle">
            {copy.v3Note}
          </Label>
        </g>
      ) : null}
      {ended ? <Summary y={height - 16} tone="fail" text={copy.beforeDeploy} /> : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: what the contract leaves out, and what it costs ---------- */

function GapScene({ copy, share, ended }: SceneProps) {
  const height = 186;
  const { covered, calls } = coverage();
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={LEFT} y={10} w={86} name={copy.web} role="client" />
      <Box x={RIGHT} y={10} w={96} name={copy.api("v4")} />
      <Lane points={lane(22)} tone="on" />
      <Label x={WIDTH / 2} y={44} size={8} mono tone="on">
        GET /orders/42
      </Label>
      <Label x={WIDTH / 2} y={58} size={8} mono tone="fail">
        {copy.uncovered}
      </Label>
      {share > 0.2 ? (
        <Row y={82} name={copy.pactVerify} text={suiteText(copy, "v4", "pact_verify")} ok />
      ) : null}
      {share > 0.4 ? (
        <Row y={102} name={copy.realCall} text={copy.shows(RECORDED.realCancel.v4)} ok={false} />
      ) : null}
      {share > 0.6 ? (
        <g>
          <Label x={LEFT} y={128} anchor="start" size={8.5} tone="idle">
            {copy.installMb(Math.round(RECORDED.installKb / 1024))}
          </Label>
          <Label x={LEFT} y={144} anchor="start" size={8.5} tone="idle">
            {copy.timing(RECORDED.medianMs.pact_verify, RECORDED.medianMs.provider_unit)}
          </Label>
        </g>
      ) : null}
      {ended ? <Summary y={height - 14} tone="block" text={copy.covered(covered, calls)} /> : null}
    </Diagram>
  );
}
