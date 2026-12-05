import { COPY } from "@/entities/pattern/catalog/cell-based-architecture/copy";
import { RECORDED } from "@/entities/pattern/catalog/cell-based-architecture/recordedRuns";
import {
  affectedTenants,
  badAt,
  caseOf,
  CELLS,
  cellOfHost,
  COUNT_UNTIL,
  deployStepAt,
  downAt,
  HOSTS,
  isOk,
  outcomeOf,
  ROUTER_TENANTS_AFTER,
  ROUTER_TENANTS_BEFORE,
  routerRun,
  TENANTS,
  tenantName,
  type RecordedCase,
  type SceneId,
} from "@/entities/pattern/catalog/cell-based-architecture/simulation";
import {
  chipAt,
  failingTenants,
  shownRequests,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/cell-based-architecture/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import { FAINT, GRID, WIRE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_800;

const SHARED = caseOf(RECORDED, "shared-poison");
const CELLED = caseOf(RECORDED, "cell-poison");
const DEPLOY_ALL = caseOf(RECORDED, "deploy-all");
const DEPLOY_WAVE = caseOf(RECORDED, "deploy-wave");
const ROUTER = routerRun();

/** Scene windows (ms) and how much slower (or faster, below 1) each scene plays them. */
const WINDOWS: Record<SceneId, { from: number; to: number; slow: number }> = {
  shared: { from: -1_000, to: COUNT_UNTIL, slow: 0.8 },
  cells: { from: -1_000, to: COUNT_UNTIL, slow: 0.8 },
  router: { from: 0, to: 6_000, slow: 1 },
  deploy: { from: -1_000, to: COUNT_UNTIL, slow: 0.8 },
};

type Copy = (typeof COPY)[keyof typeof COPY];

/** A small labelled box. Node puts its label low for a glyph above it; a chip has no glyph, so its label sits in the middle. */
function Chip({
  x,
  y,
  w,
  h,
  label,
  fontSize,
  role,
  tone,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly label: string;
  readonly fontSize: number;
  readonly role: "client" | "service";
  readonly tone?: "fail" | "probe" | undefined;
}) {
  return (
    <g>
      <Node x={x} y={y} w={w} h={h} radius={3} role={role} {...(tone ? { tone } : {})} />
      <Label x={x} y={y} size={fontSize} weight={600} tone="on" mono>
        {label}
      </Label>
    </g>
  );
}

/** One chapter's scene: a recorded run replayed, or the router model. */
export function CellBasedArchitectureScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const window = WINDOWS[scene];
  const length = (window.to - window.from) * window.slow;
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const at = window.from + Math.min(time, length) / window.slow;
  const outcome = outcomeOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene === "shared" ? (
        <PoisonView rc={SHARED} at={at} copy={copy} />
      ) : scene === "cells" ? (
        <PoisonView rc={CELLED} at={at} copy={copy} />
      ) : scene === "router" ? (
        <RouterView at={at} copy={copy} />
      ) : (
        <DeployView at={at} copy={copy} />
      )}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={342}
          y={236}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "all-affected" ? "fail" : "on"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Poison: tenants, the router and the hosts ---------- */

const BANDS = [56, 104, 152] as const;
const CHIP = { w: 26, h: 14, gap: 4 } as const;
const ROUTER_AT = { x: 150, y: 104 } as const;
const HOST_X = 262;
const hostY = (host: number) => (BANDS[cellOfHost(host)] ?? 0) + (host % 2 === 0 ? -11 : 11);

function PoisonView({
  rc,
  at,
  copy,
}: {
  readonly rc: RecordedCase;
  readonly at: number;
  readonly copy: Copy;
}) {
  const shared = rc.topology === "shared";
  const failing = failingTenants(rc.requests, at);
  // At the end of the window the counters take the whole run (the load stops just after 8 s).
  const upto = at >= COUNT_UNTIL ? Infinity : at;
  const sent = rc.requests.filter((request) => request[0] >= 0 && request[0] <= upto);
  const affected = affectedTenants(rc, Math.max(0, upto)).length;
  const poisoned = rc.poison.filter((request) => request[0] <= at).length;
  return (
    <g>
      <Label x={10} y={14} anchor="start" size={10} weight={600} tone="on">
        {shared ? copy.sharedHeader : copy.cellsHeader}
      </Label>
      {TENANTS.map((tenant) => {
        const band = BANDS[Math.floor((tenant - 1) / 4)] ?? 0;
        const spot = chipAt({ x: 30, y: band - 13 }, (tenant - 1) % 4, CHIP);
        return (
          <Chip
            key={tenant}
            x={spot.x + CHIP.w / 2}
            y={spot.y + CHIP.h / 2}
            w={CHIP.w}
            h={CHIP.h}
            role="client"
            label={tenantName(tenant)}
            fontSize={8}
            tone={failing.has(tenant) ? "fail" : undefined}
          />
        );
      })}
      {shared ? (
        <>
          <rect
            x={234}
            y={28}
            width={56}
            height={152}
            rx={6}
            fill="none"
            stroke={WIRE}
            strokeDasharray="3 3"
          />
          <Label x={294} y={104} anchor="start" size={9}>
            {copy.fleet}
          </Label>
          {HOSTS.map((host, index) => (
            <Lane
              key={host}
              points={[
                [ROUTER_AT.x + 32, ROUTER_AT.y],
                [HOST_X - 22, hostY(index)],
              ]}
              tone={downAt(rc, index, at) ? "fail" : "on"}
              weight={1}
            />
          ))}
        </>
      ) : (
        CELLS.map((cell, index) => {
          const band = BANDS[index] ?? 0;
          const down = downAt(rc, index * 2, at) || downAt(rc, index * 2 + 1, at);
          return (
            <g key={cell}>
              <rect x={234} y={band - 22} width={56} height={44} rx={6} fill="none" stroke={WIRE} />
              <Label x={294} y={band} anchor="start" size={9} mono>
                {cell}
              </Label>
              <Lane
                points={[
                  [ROUTER_AT.x + 32, ROUTER_AT.y],
                  [234, band],
                ]}
                tone={down ? "fail" : "on"}
                weight={1.2}
              />
            </g>
          );
        })
      )}
      {HOSTS.map((host, index) => (
        <Chip
          key={host}
          x={HOST_X}
          y={hostY(index)}
          w={44}
          h={16}
          role="service"
          label={host}
          fontSize={9}
          tone={downAt(rc, index, at) ? "fail" : undefined}
        />
      ))}
      <Node
        x={ROUTER_AT.x}
        y={ROUTER_AT.y}
        w={64}
        h={28}
        radius={6}
        role="gate"
        label={copy.router}
        fontSize={11}
      />
      <Label
        x={ROUTER_AT.x}
        y={ROUTER_AT.y + 30}
        size={9}
        mono
        tone={poisoned > 0 ? "fail" : "idle"}
      >
        {copy.poison(poisoned)}
      </Label>
      <Label x={30} y={196} anchor="start" size={9} mono tone={affected > 0 ? "fail" : "on"}>
        {copy.affected(affected, TENANTS.length)}
      </Label>
      <Label x={326} y={196} anchor="end" size={9} mono tone="fail">
        {copy.failed(sent.filter((request) => !isOk(request)).length)}
      </Label>
      <Label x={10} y={220} anchor="start" size={11} weight={600} tone="on">
        {at >= 0 ? copy.poisonSteps.poisoned : copy.poisonSteps.steady}
      </Label>
    </g>
  );
}

/* ---------- Router: modulo mapping against a mapping table ---------- */

const COLUMN_W = 76;
const ROUTER_CHIP = { w: 30, h: 14, gap: 3 } as const;
/** Before ADD_AT the router has three cells; then cell-4 joins and every tenant shows its new cell. */
const ADD_AT = 2_400;

function RouterView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const added = at >= ADD_AT;
  const panels = [
    { name: copy.routerPanels.modulo, run: ROUTER.modulo, top: 24 },
    { name: copy.routerPanels.table, run: ROUTER.table, top: 118 },
  ];
  return (
    <g>
      {panels.map(({ name, run, top }) => {
        const place = (cells: Readonly<Record<string, number>>, key: string) => {
          const cell = cells[key] ?? 0;
          const index = Object.keys(cells)
            .filter((other) => cells[other] === cell)
            .indexOf(key);
          return chipAt({ x: 26 + cell * (COLUMN_W + 4), y: top + 22 }, index, ROUTER_CHIP);
        };
        return (
          <g key={name}>
            <Label x={10} y={top} anchor="start" size={10} weight={600} tone="on" mono>
              {name}
            </Label>
            <Label
              x={342}
              y={top}
              anchor="end"
              size={9}
              mono
              tone={run.moved.length > 0 ? "fail" : "on"}
            >
              {copy.moved(added ? run.moved.length : 0, ROUTER_TENANTS_BEFORE.length)}
            </Label>
            {[...CELLS, "cell-4"].map((cell, index) => (
              <Label
                key={cell}
                x={26 + index * (COLUMN_W + 4) + COLUMN_W / 2 - 4}
                y={top + 14}
                size={9}
                mono
                tone={index === 3 && !added ? "idle" : "on"}
              >
                {index === 3 && !added ? "" : cell}
              </Label>
            ))}
            {ROUTER_TENANTS_AFTER.map((key) => {
              const isNew = !ROUTER_TENANTS_BEFORE.includes(key);
              if (isNew && !added) return null;
              const { x, y } = place(added ? run.after : run.before, key);
              const moved = run.moved.includes(key);
              return (
                <Chip
                  key={key}
                  x={x + ROUTER_CHIP.w / 2}
                  y={y + ROUTER_CHIP.h / 2}
                  w={ROUTER_CHIP.w}
                  h={ROUTER_CHIP.h}
                  role="client"
                  label={key}
                  fontSize={8}
                  tone={added && moved ? "fail" : isNew ? "probe" : undefined}
                />
              );
            })}
          </g>
        );
      })}
      <Label x={10} y={214} anchor="start" size={11} weight={600} tone="on">
        {added ? copy.routerSteps.after : copy.routerSteps.before}
      </Label>
    </g>
  );
}

/* ---------- Deploy: all cells at once against one cell at a time ---------- */

function DeployView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 30, w: 296, ...WINDOWS.deploy };
  const rows = [
    { rc: DEPLOY_ALL, wave: false, y: 72 },
    { rc: DEPLOY_WAVE, wave: true, y: 158 },
  ];
  return (
    <g>
      {rows.map(({ rc, wave, y }) => {
        const step = deployStepAt(rc, at);
        const upto = at >= COUNT_UNTIL ? Infinity : at;
        const sent = rc.requests.filter((request) => request[0] >= 0 && request[0] <= upto);
        const affected = affectedTenants(rc, Math.max(0, upto)).length;
        return (
          <g key={rc.case}>
            <Label x={30} y={y - 46} anchor="start" size={10} weight={600} tone="on">
              {copy.deployRow(wave)}
            </Label>
            {CELLS.map((cell, index) => (
              <Chip
                key={cell}
                x={58 + index * 64}
                y={y - 22}
                w={56}
                h={16}
                role="service"
                label={cell}
                fontSize={9}
                tone={badAt(rc, index * 2, at) ? "fail" : undefined}
              />
            ))}
            {step ? (
              <Label
                x={326}
                y={y - 22}
                anchor="end"
                size={9}
                mono
                tone={step[2] === "push" ? "fail" : "block"}
              >
                {`${step[1].split("+").length === 1 ? `${step[1]} ` : ""}${
                  copy.deployStep[step[2] as keyof Copy["deployStep"]] ?? step[2]
                }`}
              </Label>
            ) : null}
            <line x1={strip.x} x2={strip.x + strip.w} y1={y} y2={y} stroke={GRID} strokeWidth={1} />
            {shownRequests(rc.requests, strip, at)
              .filter((request) => !isOk(request))
              .map((request) => (
                <line
                  key={`${request[0]}-${request[1]}`}
                  x1={stripX(strip, request[0])}
                  x2={stripX(strip, request[0])}
                  y1={y - 5}
                  y2={y + 5}
                  stroke={toneColor("fail")}
                  strokeWidth={1}
                />
              ))}
            <line
              x1={stripX(strip, at)}
              x2={stripX(strip, at)}
              y1={y - 8}
              y2={y + 8}
              stroke={FAINT}
              strokeWidth={0.8}
            />
            <Label
              x={30}
              y={y + 22}
              anchor="start"
              size={9}
              mono
              tone={affected > 0 ? "fail" : "on"}
            >
              {copy.affected(affected, TENANTS.length)}
            </Label>
            <Label x={326} y={y + 22} anchor="end" size={9} mono tone="fail">
              {copy.failed(sent.filter((request) => !isOk(request)).length)}
            </Label>
          </g>
        );
      })}
      <Label x={strip.x} y={204} anchor="start" size={8} mono>
        {`${strip.from / 1000}s`}
      </Label>
      <Label x={stripX(strip, 0)} y={204} size={8} mono>
        0s
      </Label>
      <Label x={strip.x + strip.w} y={204} anchor="end" size={8} mono>
        {`${strip.to / 1000}s`}
      </Label>
    </g>
  );
}
