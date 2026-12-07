import { COPY } from "@/entities/pattern/catalog/proxy/copy";
import { GUARD_CALLS, RECORDED } from "@/entities/pattern/catalog/proxy/recordedRuns";
import { hitRate, ms, type SceneId } from "@/entities/pattern/catalog/proxy/simulation";
import { grown, litCount, travel } from "@/entities/pattern/catalog/proxy/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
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
export function ProxyScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const props = { copy, share, ended: time >= LOOP_MS };
  switch (scene) {
    case "eager":
      return <StartupScene {...props} modes={["eager"]} />;
    case "virtual":
      return <StartupScene {...props} modes={["eager", "lazy"]} />;
    case "cache":
      return <CacheScene {...props} />;
    case "guard":
      return <GuardScene {...props} />;
    case "bypass":
      return <BypassScene {...props} />;
    case "compare":
      return <CompareScene {...props} />;
  }
}

function Box({
  x,
  y,
  w,
  h,
  role = "service",
  tone,
  dashed = false,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly role?: keyof typeof ROLE_FILL;
  readonly tone?: Tone;
  readonly dashed?: boolean;
}) {
  const state = tone === "fail" || tone === "block" || tone === "probe";
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={5}
      fill={dashed ? "none" : state ? toneColor(tone) : ROLE_FILL[role]}
      fillOpacity={state ? 0.16 : 1}
      stroke={dashed ? WIRE : state ? toneColor(tone) : INK}
      strokeWidth={state ? 1.4 : 0.9}
      strokeDasharray={dashed ? "4 3" : undefined}
    />
  );
}

/** A labelled horizontal bar that grows over the loop, its value written after it. */
function Bar({
  x,
  y,
  label,
  value,
  max,
  full,
  share,
  tone,
  text,
}: {
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly value: number;
  readonly max: number;
  readonly full: number;
  readonly share: number;
  readonly tone: Tone;
  readonly text: string;
}) {
  const w = (value / max) * full * grown(share);
  return (
    <g>
      <Label x={x - 6} y={y + 6} anchor="end" size={8.5} tone="on">
        {label}
      </Label>
      <rect
        x={x}
        y={y}
        width={Math.max(w, share > 0.1 ? 1.5 : 0)}
        height={12}
        rx={2}
        fill={toneColor(tone)}
        fillOpacity={0.3}
        stroke={toneColor(tone)}
      />
      {share > 0.1 ? (
        <Label x={x + w + 6} y={y + 6} anchor="start" size={8.5} mono weight={700} tone="on">
          {text}
        </Label>
      ) : null}
    </g>
  );
}

/* ---------- Chapters 1 and 2: startup with the store built eagerly or on first use ---------- */

function StartupScene({
  copy,
  share,
  ended,
  modes,
}: SceneProps & { readonly modes: readonly ("eager" | "lazy")[] }) {
  const { startup } = RECORDED;
  const msMax = 32;
  const mbMax = 60;
  const x = 112;
  const full = 160;
  const groupHeight = 78;
  const height = 24 + modes.length * groupHeight;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {modes.map((mode, index) => {
        const run = startup[mode];
        const top = 6 + index * groupHeight;
        const tone: Tone = mode === "eager" ? "block" : "probe";
        return (
          <g key={mode}>
            <Label x={8} y={top + 6} anchor="start" size={9.5} weight={600} tone="on">
              {mode === "eager" ? copy.eager : copy.lazy}
            </Label>
            <Bar
              x={x}
              y={top + 16}
              label={copy.startup}
              value={run.constructMs}
              max={msMax}
              full={full}
              share={share}
              tone={tone}
              text={copy.ms(ms(run.constructMs))}
            />
            <Bar
              x={x}
              y={top + 34}
              label={copy.heap}
              value={run.heapMb}
              max={mbMax}
              full={full}
              share={share}
              tone={tone}
              text={copy.mb(run.heapMb)}
            />
            <Bar
              x={x}
              y={top + 52}
              label={copy.firstGet}
              value={run.firstGetMs}
              max={msMax}
              full={full}
              share={share}
              tone={tone}
              text={copy.ms(ms(run.firstGetMs))}
            />
          </g>
        );
      })}
      {ended ? (
        <Label
          x={WIDTH - 8}
          y={height - 10}
          anchor="end"
          size={10.5}
          weight={700}
          tone={modes.length === 1 ? "block" : "probe"}
        >
          {modes.length === 1
            ? copy.eagerSummary(ms(startup.eager.constructMs), copy.mb(startup.eager.heapMb))
            : copy.virtualSummary(ms(startup.lazy.firstGetMs))}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: a caching proxy over the request mix ---------- */

function CacheScene({ copy, share, ended }: SceneProps) {
  const { cache } = RECORDED;
  const usMax = Math.max(...cache.rows.map((row) => row.usPerRequest));
  const height = 202;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {cache.rows.map((row, index) => {
        const top = 6 + index * 44;
        const label = row.capacity === 0 ? copy.direct : copy.capacity(row.capacity);
        return (
          <g key={row.capacity}>
            <Label x={8} y={top + 8} anchor="start" size={9.5} weight={600} tone="on">
              {label}
            </Label>
            <Label x={WIDTH - 8} y={top + 8} anchor="end" size={9} mono weight={700} tone="probe">
              {copy.hit(hitRate(row))}
            </Label>
            <Bar
              x={70}
              y={top + 18}
              label=""
              value={row.usPerRequest}
              max={usMax}
              full={170}
              share={share}
              tone={index === 0 ? "on" : "probe"}
              text={copy.us(row.usPerRequest)}
            />
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 8} y={height - 10} anchor="end" size={10.5} weight={700} tone="probe">
          {copy.cacheSummary(cache.requests, cache.distinct)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: a protection proxy checks each call ---------- */

function GuardScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(GUARD_CALLS.length, share);
  const { guard } = RECORDED;
  const height = 178;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {GUARD_CALLS.map((call, index) => {
        const y = 8 + index * 24;
        const on = index < lit;
        const tone: Tone | undefined = on ? (call.allowed ? "probe" : "fail") : undefined;
        return (
          <g key={`${call.user}-${call.call}`}>
            <Label x={8} y={y + 9} anchor="start" size={9} mono tone="on">
              {`${call.user} (${call.role})`}
            </Label>
            <Box x={150} y={y} w={96} h={18} role="worker" tone={tone} />
            <Label x={198} y={y + 9} size={8.5} mono tone="on">
              {call.call}
            </Label>
            {on ? (
              <Label
                x={WIDTH - 8}
                y={y + 9}
                anchor="end"
                size={9}
                weight={700}
                tone={call.allowed ? "probe" : "fail"}
              >
                {call.allowed ? copy.allowed : copy.denied}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 8} y={height - 12} anchor="end" size={10.5} weight={700} tone="probe">
          {copy.guardSummary(guard.denied, guard.auditedDeletes + guard.auditedPurges)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: the store's own deletes never pass the proxy ---------- */

function BypassScene({ copy, share, ended }: SceneProps) {
  const { guard } = RECORDED;
  const cols = 30;
  const cell = 11;
  const lit = Math.round(grown(share) * guard.storeDeletes);
  const height = 186;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={8} y={8} w={130} h={40} role="gate" />
      <Label x={73} y={20} size={9.5} weight={700} tone="on">
        {copy.guard}
      </Label>
      <Label x={73} y={36} size={8} mono tone="on">
        {copy.auditLine(guard.auditedDeletes, guard.auditedPurges)}
      </Label>
      <Lane
        points={[
          [140, 28],
          [214, 28],
        ]}
        tone="on"
        weight={1.2}
      />
      <Label x={177} y={18} size={8} mono tone="on">
        {copy.purge}
      </Label>
      <Box x={216} y={8} w={128} h={40} role="store" />
      <Label x={280} y={20} size={9.5} weight={700} tone="on">
        {copy.store}
      </Label>
      <Label x={280} y={36} size={8} mono weight={700} tone="fail">
        {copy.selfDelete(guard.unauditedDeletes)}
      </Label>
      {Array.from({ length: guard.storeDeletes }, (_, index) => {
        const on = index < lit;
        const audited = index < guard.auditedDeletes;
        const tone: Tone = audited ? "probe" : "fail";
        return (
          <rect
            key={index}
            x={11 + (index % cols) * cell}
            y={62 + Math.floor(index / cols) * cell}
            width={cell - 2}
            height={cell - 2}
            rx={1.5}
            fill={on ? toneColor(tone) : "none"}
            fillOpacity={on ? 0.45 : 1}
            stroke={on ? toneColor(tone) : WIRE}
            strokeWidth={0.7}
          />
        );
      })}
      {ended ? (
        <Label x={WIDTH - 8} y={height - 12} anchor="end" size={10} weight={700} tone="fail">
          {copy.bypassSummary(guard.storeDeletes, guard.auditedDeletes)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 6: decorator, proxy and reverse proxy side by side ---------- */

function CompareScene({ copy, share }: SceneProps) {
  const rows = [
    { name: copy.decorator, boxes: ["Logging", "Metrics", "Retry"], end: copy.subject },
    { name: copy.proxy, boxes: ["Proxy"], end: copy.subject },
    { name: copy.reverseProxy, boxes: ["NGINX"], end: copy.servers },
  ];
  const height = 210;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {rows.map((row, index) => {
        const top = 8 + index * 68;
        const y = top + 34;
        const t = travel(share, 0.08 + index * 0.28, 0.32 + index * 0.28);
        const boxW = row.boxes.length > 1 ? 52 : 70;
        const start = 34;
        const lane: [number, number][] = [
          [start, y],
          [276, y],
        ];
        // Boxes the lane passes through; the wire and the packet are drawn only between them.
        const spans = row.boxes.map((_, b) => {
          const x = start + 16 + b * (boxW + 8);
          return [x, x + boxW] as const;
        });
        const gaps: [number, number][] = [];
        let from = start;
        for (const [left, right] of spans) {
          gaps.push([from, left]);
          from = right;
        }
        gaps.push([from, 276]);
        const packetX = t === undefined ? undefined : start + (276 - start) * t;
        const hidden =
          packetX === undefined ||
          spans.some(([left, right]) => packetX > left - 5 && packetX < right + 5);
        return (
          <g key={row.name}>
            <Label x={8} y={top + 8} anchor="start" size={9.5} weight={600} tone="on">
              {row.name}
            </Label>
            <circle cx={20} cy={y} r={7} fill={ROLE_FILL.client} stroke={INK} strokeWidth={0.9} />
            {gaps.map(([left, right]) => (
              <Lane
                key={left}
                points={[
                  [left, y],
                  [right, y],
                ]}
                tone="idle"
                weight={1}
                dashed={index === 2 && left > start}
                arrow={right === 276}
              />
            ))}
            {row.boxes.map((box, b) => {
              const x = start + 16 + b * (boxW + 8);
              return (
                <g key={box}>
                  <Box x={x} y={y - 11} w={boxW} h={22} role="gate" />
                  <Label x={x + boxW / 2} y={y} size={8} mono tone="on">
                    {box}
                  </Label>
                </g>
              );
            })}
            {index === 2 ? (
              <Label x={220} y={y - 18} size={8} tone="idle">
                {copy.network}
              </Label>
            ) : null}
            <Box x={278} y={y - 14} w={66} h={28} role="store" />
            <Label x={311} y={y} size={8.5} tone="on">
              {row.end}
            </Label>
            {t !== undefined && !hidden ? <Packet points={lane} t={t} r={4.5} /> : null}
          </g>
        );
      })}
    </Diagram>
  );
}
