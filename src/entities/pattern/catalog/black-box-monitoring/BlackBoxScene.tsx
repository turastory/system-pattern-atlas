import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/black-box-monitoring/copy";
import {
  APP,
  BACKENDS,
  between,
  CERT_DAYS,
  EVENTS,
  firing,
  firstFiringAfter,
  GRAY_BACKEND,
  type Point,
  PROBE,
  SCENE_TIMING,
  type SceneId,
  USERS,
  usersBetween,
} from "@/entities/pattern/catalog/black-box-monitoring/simulation";
import {
  axisX,
  BAND,
  count,
  FAIL,
  GUIDE,
  LINE,
  PASS,
  s1,
  spans,
} from "@/entities/pattern/catalog/black-box-monitoring/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const PLOT0 = 98;
const IDLE = "#eceef2";

type Copy = (typeof COPY)["ko" | "en"];

function Frame({
  copy,
  scene,
  height,
  children,
}: {
  copy: Copy;
  scene: SceneId;
  height: number;
  children: ReactNode;
}) {
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {children}
    </Diagram>
  );
}

interface View {
  readonly from: number;
  readonly to: number;
  readonly now: number;
}
const xOf = (view: View, s: number) => axisX(s, view.from, view.to, PLOT0, X1);

type RowSpec =
  | { kind: "line"; label: string; points: readonly Point[]; max: number }
  | { kind: "strip"; label: string; points: readonly Point[]; isAlert?: false }
  | { kind: "alert"; label: string; stretches: readonly [number, number][] };

const LINE_H = 22;
const STRIP_H = 10;
const heightOf = (row: RowSpec) => (row.kind === "line" ? LINE_H : STRIP_H);
const GAP = 9;

/** Rows stacked from `top`: lines, probe strips (green or red) and alert strips (red while firing). */
function Rows({ rows, view, top }: { rows: readonly RowSpec[]; view: View; top: number }) {
  const tops = rows.map((_, i) =>
    rows.slice(0, i).reduce((sum, row) => sum + heightOf(row) + GAP, top),
  );
  const visible = Math.min(view.to, view.now);
  return (
    <g>
      {rows.map((row, index) => {
        const rowTop = tops[index]!;
        const h = heightOf(row);
        const label = (
          <Label x={X0} y={rowTop + h / 2 + 3} anchor="start" size={8.5} mono tone="on">
            {row.label}
          </Label>
        );
        if (row.kind === "line") {
          const yv = (v: number) => rowTop + h - Math.min(1, v / row.max) * h;
          const pts = between(row.points, view.from, visible).filter((p) => Number.isFinite(p.v));
          return (
            <g key={index}>
              {label}
              <line
                x1={PLOT0}
                x2={X1}
                y1={rowTop + h}
                y2={rowTop + h}
                stroke={WIRE}
                strokeWidth={0.6}
              />
              {pts.slice(1).map((p, i) => (
                <line
                  key={p.s}
                  x1={xOf(view, pts[i]!.s)}
                  x2={xOf(view, p.s)}
                  y1={yv(pts[i]!.v)}
                  y2={yv(p.v)}
                  stroke={LINE}
                  strokeWidth={1.4}
                />
              ))}
            </g>
          );
        }
        if (row.kind === "alert") {
          return (
            <g key={index}>
              {label}
              <rect
                x={PLOT0}
                y={rowTop}
                width={xOf(view, visible) - PLOT0}
                height={h}
                fill={IDLE}
              />
              {row.stretches.map(([a, b]) => {
                const from = Math.max(a, view.from);
                const to = Math.min(b, visible);
                if (to <= from) return null;
                return (
                  <rect
                    key={a}
                    x={xOf(view, from)}
                    y={rowTop}
                    width={xOf(view, to) - xOf(view, from)}
                    height={h}
                    fill={FAIL}
                  />
                );
              })}
            </g>
          );
        }
        return (
          <g key={index}>
            {label}
            {spans(between(row.points, view.from - 5, view.to), view.to).map((span) => {
              const from = Math.max(span.from, view.from);
              const to = Math.min(span.to, visible);
              if (to <= from) return null;
              return (
                <rect
                  key={span.from}
                  x={xOf(view, from)}
                  y={rowTop}
                  width={xOf(view, to) - xOf(view, from)}
                  height={h}
                  fill={span.v >= 1 ? PASS : FAIL}
                />
              );
            })}
          </g>
        );
      })}
    </g>
  );
}
const rowsHeight = (rows: readonly RowSpec[]) =>
  rows.reduce((sum, row) => sum + heightOf(row) + GAP, 0) - GAP;

function Bands({
  view,
  bands,
  top,
  bottom,
}: {
  view: View;
  bands: readonly { from: number; to: number; label?: string }[];
  top: number;
  bottom: number;
}) {
  return (
    <g>
      {bands.map((band) => (
        <g key={band.from}>
          <rect
            x={xOf(view, band.from)}
            y={top}
            width={xOf(view, band.to) - xOf(view, band.from)}
            height={bottom - top}
            fill={BAND}
          />
          {band.label ? (
            <Label
              x={(xOf(view, band.from) + xOf(view, band.to)) / 2}
              y={top - 6}
              size={8.5}
              mono
              weight={700}
            >
              {band.label}
            </Label>
          ) : null}
        </g>
      ))}
    </g>
  );
}

function Axis({
  copy,
  view,
  marks,
  y,
}: {
  copy: Copy;
  view: View;
  marks: readonly number[];
  y: number;
}) {
  return (
    <g>
      {marks.map((s) => (
        <Label key={s} x={xOf(view, s)} y={y} size={8.5} mono>
          {copy.axisS(s)}
        </Label>
      ))}
    </g>
  );
}

const perSecondPoints = (values: readonly number[]): Point[] =>
  values.map((v, s) => ({ s: s + 0.5, v }));

/** The users' requests the backends received, all backends summed. */
const APP_RPS: Point[] = APP.userRps[BACKENDS[0]].map((p, i) => ({
  s: p.s,
  v: BACKENDS.reduce((sum, b) => sum + (APP.userRps[b][i]?.v ?? 0), 0),
}));
const ALL_UP: Point[] = APP.up[BACKENDS[0]].map((p, i) => ({
  s: p.s,
  v: BACKENDS.every((b) => APP.up[b][i]?.v === 1) ? 1 : 0,
}));
const USERS_FAILED: Point[] = USERS.ok.map((ok, s) => {
  const failed = USERS.http5xx[s]! + USERS.dnsError[s]! + USERS.tlsError[s]!;
  return { s: s + 0.5, v: ok + failed === 0 ? NaN : failed / (ok + failed) };
});

/** Chapter 1: the DNS and TLS incidents from inside: up stays 1, no errors, requests stop. */
function InsideScene({ copy, view }: { copy: Copy; view: View }) {
  const rows: RowSpec[] = [
    { kind: "line", label: copy.usersOk, points: perSecondPoints(USERS.ok), max: 22 },
    { kind: "line", label: copy.appRps, points: APP_RPS, max: 22 },
    { kind: "line", label: copy.appErrors, points: APP.errorRatioAll, max: 1 },
    { kind: "strip", label: copy.appUp, points: ALL_UP },
  ];
  const top = 38;
  const bottom = top + rowsHeight(rows);
  const dns = usersBetween(Math.round(EVENTS.dnsBreak), Math.round(EVENTS.dnsFix));
  const tls = usersBetween(Math.round(EVENTS.certExpired), Math.round(EVENTS.certGood));
  return (
    <Frame copy={copy} scene="inside" height={bottom + 34}>
      <Bands
        view={view}
        top={top - 4}
        bottom={bottom + 2}
        bands={[
          { from: EVENTS.dnsBreak, to: EVENTS.dnsFix, label: copy.dnsBand },
          { from: EVENTS.certExpired, to: EVENTS.certGood, label: copy.tlsBand },
        ]}
      />
      <Rows rows={rows} view={view} top={top} />
      <Axis copy={copy} view={view} marks={[60, 120, 180, 240]} y={bottom + 12} />
      {view.now >= view.to ? (
        <Label x={X0} y={bottom + 28} anchor="start" size={9.5} mono weight={700} tone="fail">
          {copy.insideOutcome(count(dns.dns + tls.tls))}
        </Label>
      ) : null}
    </Frame>
  );
}

/** Chapter 2: the same incidents probed from outside. */
function ProbeScene({ copy, view }: { copy: Copy; view: View }) {
  const rows: RowSpec[] = [
    { kind: "line", label: copy.usersOk, points: perSecondPoints(USERS.ok), max: 22 },
    { kind: "strip", label: copy.probeDns, points: PROBE.dns },
    { kind: "strip", label: copy.probe15, points: PROBE.public15 },
    { kind: "strip", label: copy.probe60, points: PROBE.public60 },
  ];
  const top = 38;
  const bottom = top + rowsHeight(rows);
  const dnsS = firstFiringAfter("ProbeFailingNoFor", "probe_dns", EVENTS.dnsBreak, "10.231.0.53")!;
  const s15 = firstFiringAfter("ProbeFailingNoFor", "probe_15s", EVENTS.dnsBreak)!;
  return (
    <Frame copy={copy} scene="probe" height={bottom + 34}>
      <Bands
        view={view}
        top={top - 4}
        bottom={bottom + 2}
        bands={[
          { from: EVENTS.dnsBreak, to: EVENTS.dnsFix, label: copy.dnsBand },
          { from: EVENTS.certExpired, to: EVENTS.certGood, label: copy.tlsBand },
        ]}
      />
      <Rows rows={rows} view={view} top={top} />
      <Axis copy={copy} view={view} marks={[60, 120, 180, 240]} y={bottom + 12} />
      {view.now >= view.to ? (
        <Label x={X0} y={bottom + 28} anchor="start" size={9.5} mono weight={700} tone="fail">
          {copy.probeOutcome(s1(dnsS), s1(s15))}
        </Label>
      ) : null}
    </Frame>
  );
}

/** Chapter 3: days left on the certificate, and the 14-day threshold. */
function CertScene({ copy, view }: { copy: Copy; view: View }) {
  const top = 34;
  const H = 90;
  const max = 100;
  const y = (d: number) => top + H - Math.min(1, Math.max(0, d) / max) * H;
  const pts = between(CERT_DAYS, view.from, Math.min(view.to, view.now));
  const first = CERT_DAYS[0]!;
  const last = CERT_DAYS.at(-1)!;
  return (
    <Frame copy={copy} scene="cert" height={top + H + 26}>
      <Bands
        view={view}
        top={top}
        bottom={top + H}
        bands={[{ from: EVENTS.certExpired, to: EVENTS.certGood }]}
      />
      <Label
        x={(xOf(view, EVENTS.certExpired) + xOf(view, EVENTS.certGood)) / 2}
        y={top - 6}
        size={8.5}
        mono
        weight={700}
        tone="fail"
      >
        {copy.expiredBand}
      </Label>
      {[0, 14, 50, 100].map((d) => (
        <g key={d}>
          <line
            x1={PLOT0}
            x2={X1}
            y1={y(d)}
            y2={y(d)}
            stroke={d === 14 ? FAIL : d === 0 ? WIRE : IDLE}
            strokeWidth={d === 14 ? 0.8 : 0.6}
            strokeDasharray={d === 14 ? "3 2" : undefined}
          />
          <Label x={PLOT0 - 4} y={y(d) + 3} anchor="end" size={8} mono>
            {copy.days(String(d))}
          </Label>
        </g>
      ))}
      {pts.map((p, i) => {
        const prev = pts[i - 1];
        if (!prev || p.s - prev.s > 20)
          return <circle key={p.s} cx={xOf(view, p.s)} cy={y(p.v)} r={1.6} fill={LINE} />;
        return (
          <line
            key={p.s}
            x1={xOf(view, prev.s)}
            x2={xOf(view, p.s)}
            y1={y(prev.v)}
            y2={y(p.v)}
            stroke={p.v < 14 ? FAIL : LINE}
            strokeWidth={1.4}
          />
        );
      })}
      {view.now >= view.to ? (
        <g>
          <Label
            x={xOf(view, first.s) + 4}
            y={y(first.v) + 12}
            anchor="start"
            size={8.5}
            mono
            weight={700}
            tone="probe"
          >
            {copy.days(first.v.toFixed(1))}
          </Label>
          <Label x={X1} y={y(14) - 6} anchor="end" size={8.5} mono weight={700} tone="fail">
            {copy.days(last.v.toFixed(1))}
          </Label>
        </g>
      ) : null}
      <Axis copy={copy} view={view} marks={[180, 300, 540]} y={top + H + 12} />
    </Frame>
  );
}

/** Chapter 4: one backend fails; the public probe never lands on it, the backend probe does. */
function GrayScene({ copy, view }: { copy: Copy; view: View }) {
  const other = BACKENDS.find((b) => b !== GRAY_BACKEND)!;
  const rows: RowSpec[] = [
    { kind: "line", label: copy.usersFailed, points: USERS_FAILED, max: 1 },
    { kind: "strip", label: copy.publicProbe, points: PROBE.public15 },
    {
      kind: "line",
      label: copy.backendErrors(GRAY_BACKEND),
      points: APP.errorRatio[GRAY_BACKEND],
      max: 1,
    },
    { kind: "strip", label: copy.backendProbe(GRAY_BACKEND), points: PROBE.backend[GRAY_BACKEND] },
    { kind: "strip", label: copy.backendProbe(other), points: PROBE.backend[other] },
  ];
  const top = 26;
  const bottom = top + rowsHeight(rows);
  const s = firstFiringAfter(
    "ProbeFailingNoFor",
    "probe_instance",
    EVENTS.grayStart,
    `http://${GRAY_BACKEND}:8080/`,
  )!;
  return (
    <Frame copy={copy} scene="gray" height={bottom + 34}>
      <Bands
        view={view}
        top={top - 4}
        bottom={bottom + 2}
        bands={[{ from: EVENTS.grayStart, to: EVENTS.grayEnd }]}
      />
      <Rows rows={rows} view={view} top={top} />
      <Axis copy={copy} view={view} marks={[300, 390]} y={bottom + 12} />
      {view.now >= view.to ? (
        <Label x={X0} y={bottom + 28} anchor="start" size={9.5} mono weight={700} tone="fail">
          {copy.grayOutcome(s1(s))}
        </Label>
      ) : null}
    </Frame>
  );
}

/** Chapter 5: the outage seen by a 15 s and a 60 s probe, and when each alert fired. */
function IntervalScene({ copy, view }: { copy: Copy; view: View }) {
  const rows: RowSpec[] = [
    { kind: "strip", label: copy.probe15, points: PROBE.public15 },
    { kind: "alert", label: copy.noFor, stretches: firing("ProbeFailingNoFor", "probe_15s") },
    { kind: "strip", label: copy.probe60, points: PROBE.public60 },
    { kind: "alert", label: copy.noFor, stretches: firing("ProbeFailingNoFor", "probe_60s") },
  ];
  const top = 26;
  const bottom = top + rowsHeight(rows);
  const s15 = firstFiringAfter("ProbeFailingNoFor", "probe_15s", EVENTS.outageStart)!;
  const s60 = firstFiringAfter("ProbeFailingNoFor", "probe_60s", EVENTS.outageStart)!;
  return (
    <Frame copy={copy} scene="interval" height={bottom + 34}>
      <Bands
        view={view}
        top={top - 4}
        bottom={bottom + 2}
        bands={[{ from: EVENTS.outageStart, to: EVENTS.outageEnd }]}
      />
      <Rows rows={rows} view={view} top={top} />
      <Axis copy={copy} view={view} marks={[540, 660]} y={bottom + 12} />
      {view.now >= view.to ? (
        <Label x={X0} y={bottom + 28} anchor="start" size={9.5} mono weight={700} tone="fail">
          {copy.intervalOutcome(s1(s15), s1(s60))}
        </Label>
      ) : null}
    </Frame>
  );
}

/** Chapter 6: one failed probe per job, with and without for: 30s. */
function BlipScene({ copy, view }: { copy: Copy; view: View }) {
  const rows: RowSpec[] = [
    { kind: "strip", label: copy.probe15, points: PROBE.public15 },
    { kind: "alert", label: copy.noFor, stretches: firing("ProbeFailingNoFor", "probe_15s") },
    { kind: "alert", label: copy.for30, stretches: firing("ProbeFailing", "probe_15s") },
    { kind: "strip", label: copy.probe60, points: PROBE.public60 },
    { kind: "alert", label: copy.noFor, stretches: firing("ProbeFailingNoFor", "probe_60s") },
    { kind: "alert", label: copy.for30, stretches: firing("ProbeFailing", "probe_60s") },
  ];
  const top = 26;
  const bottom = top + rowsHeight(rows);
  return (
    <Frame copy={copy} scene="blip" height={bottom + 34}>
      <Rows rows={rows} view={view} top={top} />
      <line
        x1={xOf(view, EVENTS.blip)}
        x2={xOf(view, EVENTS.blip)}
        y1={top - 4}
        y2={bottom + 2}
        stroke={GUIDE}
        strokeWidth={0.8}
        strokeDasharray="2 2"
      />
      <Axis copy={copy} view={view} marks={[420, 480, 540]} y={bottom + 12} />
      {view.now >= view.to ? (
        <Label x={X0} y={bottom + 28} anchor="start" size={9.5} mono weight={700} tone="fail">
          {copy.blipOutcome}
        </Label>
      ) : null}
    </Frame>
  );
}

const WINDOWS: Record<SceneId, readonly [number, number]> = {
  inside: [40, 260],
  probe: [40, 260],
  cert: [0, 720],
  gray: [280, 410],
  interval: [520, 740],
  blip: [405, 560],
};

/** One chapter's scene, looping its view of the recorded run. */
export function BlackBoxScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  const [from, to] = WINDOWS[scene];
  const view = { from, to, now: from + progress * (to - from) };
  if (scene === "inside") return <InsideScene copy={copy} view={view} />;
  if (scene === "probe") return <ProbeScene copy={copy} view={view} />;
  if (scene === "cert") return <CertScene copy={copy} view={view} />;
  if (scene === "gray") return <GrayScene copy={copy} view={view} />;
  if (scene === "interval") return <IntervalScene copy={copy} view={view} />;
  return <BlipScene copy={copy} view={view} />;
}
