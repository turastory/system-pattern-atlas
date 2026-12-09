import { COPY } from "@/entities/pattern/catalog/busy-database/copy";
import {
  outsideMs,
  RECORDED,
  type WayName,
} from "@/entities/pattern/catalog/busy-database/recordedRuns";
import {
  CLIENTS,
  recordedOnOneConnection,
  SCENE_TIMING,
  type SceneId,
} from "@/entities/pattern/catalog/busy-database/simulation";
import {
  DATA_COLOR,
  EMPTY_COLOR,
  EXTRA_COLOR,
  grouped,
  msText,
  rateText,
} from "@/entities/pattern/catalog/busy-database/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, MUTED } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const BAR_W = 336;

type Copy = (typeof COPY)["ko" | "en"];

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** Share of row `index` of `count` revealed at `progress`, one row after another. */
const rowShare = (progress: number, index: number, count: number) =>
  clamp((progress * 1.25 - index / count) * count);

/** Name at the left, value at the right on the same line, then a bar of stacked parts below. */
function BarRow({
  y,
  label,
  value,
  parts,
  tone,
  isShown,
}: {
  y: number;
  label: string;
  value: string;
  parts: readonly { readonly share: number; readonly color: string }[];
  tone: "on" | "block";
  isShown: boolean;
}) {
  const widths = parts.map((part) => Math.max(part.share > 0 ? 1.5 : 0, BAR_W * part.share));
  const starts = widths.map((_, index) => X0 + widths.slice(0, index).reduce((a, b) => a + b, 0));
  return (
    <g>
      <Label x={X0} y={y} anchor="start" size={9.5} mono tone="on">
        {label}
      </Label>
      <rect
        x={X0}
        y={y + 8}
        width={BAR_W}
        height={9}
        fill="none"
        stroke={EMPTY_COLOR}
        strokeWidth={0.6}
      />
      {parts.map((part, index) => (
        <rect
          key={index}
          x={starts[index]}
          y={y + 8}
          width={widths[index]}
          height={9}
          fill={part.color}
        />
      ))}
      {isShown ? (
        <Label x={X1} y={y} anchor="end" size={9} mono weight={700} tone={tone}>
          {value}
        </Label>
      ) : null}
    </g>
  );
}

/** Chapter 1: engine time of the request formatted in SQL, split by the plain-row query's time. */
function FormatScene({ copy, progress }: { copy: Copy; progress: number }) {
  const { inDatabase, inApplication } = RECORDED;
  const max = inDatabase.engineMs;
  const t0 = rowShare(progress, 0, 2);
  const t1 = rowShare(progress, 1, 2);
  const base = inApplication.engineMs / max;
  return (
    <Diagram width={WIDTH} height={128} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.format}
      </Label>
      <BarRow
        y={36}
        label={copy.way.inDatabase}
        value={copy.ms(msText(inDatabase.engineMs))}
        parts={[
          { share: Math.min(base, t0), color: DATA_COLOR },
          { share: Math.max(0, t0 - base), color: EXTRA_COLOR },
        ]}
        tone="block"
        isShown={t0 >= 1}
      />
      <BarRow
        y={70}
        label={copy.way.inApplication}
        value={copy.ms(msText(inApplication.engineMs))}
        parts={[{ share: base * t1, color: DATA_COLOR }]}
        tone="on"
        isShown={t1 >= 1}
      />
      {t1 >= 1 ? (
        <>
          <rect x={X0} y={104} width={8} height={8} fill={DATA_COLOR} />
          <Label x={X0 + 12} y={108.5} anchor="start" size={9} mono>
            {copy.findJoin}
          </Label>
          <rect x={150} y={104} width={8} height={8} fill={EXTRA_COLOR} />
          <Label x={162} y={108.5} anchor="start" size={9} mono tone="block">
            {copy.formatting}
          </Label>
        </>
      ) : null}
    </Diagram>
  );
}

/** Chapter 2: the SQL-formatted request on one connection with 1, 10 and 50 callers. */
function QueueScene({ copy, progress }: { copy: Copy; progress: number }) {
  const reports = CLIENTS.map((clients) => ({
    clients,
    report: recordedOnOneConnection("inDatabase", clients),
  }));
  const max = Math.max(...reports.map((row) => row.report.meanResponseMs));
  const cap = reports.at(-1)!.report.throughputPerSec;
  const isDone = progress >= 0.85;
  return (
    <Diagram width={WIDTH} height={30 + reports.length * 32 + 22} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.queue}
      </Label>
      {reports.map(({ clients, report }, index) => {
        const t = rowShare(progress, index, reports.length);
        return (
          <BarRow
            key={clients}
            y={34 + index * 32}
            label={copy.clients(clients)}
            value={copy.response(msText(report.meanResponseMs))}
            parts={[{ share: (report.meanResponseMs / max) * t, color: EXTRA_COLOR }]}
            tone={index === reports.length - 1 ? "block" : "on"}
            isShown={t >= 1}
          />
        );
      })}
      {isDone ? (
        <Label
          x={X1}
          y={34 + reports.length * 32 + 6}
          anchor="end"
          size={9.5}
          mono
          weight={700}
          tone="block"
        >
          {copy.cap(rateText(cap))}
        </Label>
      ) : null}
    </Diagram>
  );
}

/** Chapter 3: the two ways with 50 callers: database and application time, and throughput. */
function MoveScene({ copy, progress }: { copy: Copy; progress: number }) {
  const ways: { name: WayName; isExtra: boolean }[] = [
    { name: "inDatabase", isExtra: true },
    { name: "inApplication", isExtra: false },
  ];
  const max = Math.max(
    ...ways.map(({ name }) => RECORDED[name].engineMs + outsideMs(RECORDED[name])),
  );
  return (
    <Diagram width={WIDTH} height={146} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.move}
      </Label>
      {ways.map(({ name, isExtra }, index) => {
        const way = RECORDED[name];
        const outside = outsideMs(way);
        const report = recordedOnOneConnection(name, 50);
        const t = rowShare(progress, index, ways.length);
        const y = 36 + index * 54;
        return (
          <g key={name}>
            <Label x={X0} y={y} anchor="start" size={9.5} mono weight={700} tone="on">
              {copy.way[name]}
            </Label>
            {t >= 1 ? (
              <Label
                x={X1}
                y={y}
                anchor="end"
                size={9.5}
                mono
                weight={700}
                tone={isExtra ? "block" : "on"}
              >
                {copy.perSec(rateText(report.throughputPerSec))}
              </Label>
            ) : null}
            <Label x={X0} y={y + 14} anchor="start" size={9} mono>
              {copy.dbApp(msText(way.engineMs), msText(outside))}
            </Label>
            <rect
              x={X0}
              y={y + 21}
              width={Math.max(1.5, (way.engineMs / max) * BAR_W * t)}
              height={10}
              fill={isExtra ? EXTRA_COLOR : DATA_COLOR}
            />
            <rect
              x={X0 + Math.max(1.5, (way.engineMs / max) * BAR_W * t)}
              y={y + 21}
              width={(outside / max) * BAR_W * t}
              height={10}
              fill={GRID}
              stroke={MUTED}
              strokeWidth={0.5}
            />
          </g>
        );
      })}
    </Diagram>
  );
}

/** Chapter 4: rows and bytes each way returned, with its engine time. */
function FetchScene({ copy, progress }: { copy: Copy; progress: number }) {
  const ways: { name: WayName; isExtra: boolean }[] = [
    { name: "inDatabase", isExtra: false },
    { name: "inApplication", isExtra: false },
    { name: "fetchAll", isExtra: true },
  ];
  const max = RECORDED.fetchAll.bytes;
  return (
    <Diagram width={WIDTH} height={30 + ways.length * 44} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.fetch}
      </Label>
      {ways.map(({ name, isExtra }, index) => {
        const way = RECORDED[name];
        const t = rowShare(progress, index, ways.length);
        const y = 34 + index * 44;
        return (
          <g key={name}>
            <BarRow
              y={y}
              label={copy.way[name]}
              value={copy.ms(msText(way.engineMs))}
              parts={[{ share: (way.bytes / max) * t, color: isExtra ? EXTRA_COLOR : DATA_COLOR }]}
              tone={isExtra ? "block" : "on"}
              isShown={t >= 1}
            />
            {t >= 1 ? (
              <Label
                x={X0}
                y={y + 26}
                anchor="start"
                size={9}
                mono
                tone={isExtra ? "block" : "idle"}
              >
                {copy.rowsBytes(grouped(way.rows), grouped(way.bytes))}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/** Chapter 5: the three ways on log scales of bytes sent and engine time. */
function DetectScene({ copy, progress }: { copy: Copy; progress: number }) {
  const left = 44;
  const right = 336;
  const top = 44;
  const bottom = 164;
  // Decades 10^3..10^7 bytes and 10^-2..10^2 ms.
  const x = (bytes: number) => left + ((Math.log10(bytes) - 3) / 4) * (right - left);
  const y = (ms: number) => bottom - ((Math.log10(ms) + 2) / 4) * (bottom - top);
  const ways: { name: WayName; anchor: "start" | "end"; dx: number; dy: number }[] = [
    { name: "inDatabase", anchor: "start", dx: 7, dy: -9 },
    { name: "inApplication", anchor: "start", dx: 7, dy: 10 },
    { name: "fetchAll", anchor: "end", dx: -7, dy: -10 },
  ];
  return (
    <Diagram width={WIDTH} height={200} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.detect}
      </Label>
      <line x1={left} y1={bottom} x2={right} y2={bottom} stroke={INK} strokeWidth={0.8} />
      <line x1={left} y1={top} x2={left} y2={bottom} stroke={INK} strokeWidth={0.8} />
      {[3, 4, 5, 6, 7].map((decade) => (
        <Label key={decade} x={x(10 ** decade)} y={bottom + 12} size={8} mono>
          {`1e${decade}`}
        </Label>
      ))}
      {[-2, -1, 0, 1, 2].map((decade) => (
        <Label key={decade} x={left - 9} y={y(10 ** decade)} anchor="end" size={8} mono>
          {`1e${decade}`}
        </Label>
      ))}
      <Label x={right} y={bottom + 26} anchor="end" size={8.5} mono>
        {copy.axisBytes}
      </Label>
      <Label x={left + 4} y={top - 10} anchor="start" size={8.5} mono>
        {copy.axisMs}
      </Label>
      {ways.map(({ name, anchor, dx, dy }, index) => {
        const way = RECORDED[name];
        const isShown = rowShare(progress, index, ways.length) >= 1;
        if (!isShown) return null;
        const px = x(way.bytes);
        const py = y(way.engineMs);
        const isExtra = name !== "inApplication";
        return (
          <g key={name}>
            <circle cx={px} cy={py} r={4} fill={isExtra ? EXTRA_COLOR : DATA_COLOR} />
            <Label
              x={px + dx}
              y={py + dy}
              anchor={anchor}
              size={8.5}
              mono
              weight={700}
              tone={isExtra ? "block" : "on"}
            >
              {copy.way[name]}
            </Label>
          </g>
        );
      })}
    </Diagram>
  );
}

/** One chapter's scene, looping. */
export function BusyDatabaseScene({ scene }: { scene: SceneId }) {
  const copy = COPY[useLocale()];
  const period = SCENE_TIMING.playMs + SCENE_TIMING.holdMs;
  const elapsed = useLoopTime(period, SCENE_TIMING.playMs + 50);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  switch (scene) {
    case "format":
      return <FormatScene copy={copy} progress={progress} />;
    case "queue":
      return <QueueScene copy={copy} progress={progress} />;
    case "move":
      return <MoveScene copy={copy} progress={progress} />;
    case "fetch":
      return <FetchScene copy={copy} progress={progress} />;
    case "detect":
      return <DetectScene copy={copy} progress={progress} />;
  }
}
