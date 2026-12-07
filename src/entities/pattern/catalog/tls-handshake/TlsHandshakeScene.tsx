import {
  Lifelines,
  lastSent,
  lineGap,
  SequenceMessages,
  sequenceY,
  type SequenceLayout,
} from "@/entities/pattern/catalog/tcp-handshake/sequence";
import type { SequenceRun } from "@/entities/pattern/catalog/tcp-handshake/simulation";
import { COPY } from "@/entities/pattern/catalog/tls-handshake/copy";
import {
  CONNECTIONS,
  connectionRun,
  replayRun,
} from "@/entities/pattern/catalog/tls-handshake/simulation";
import { TLS_RUN, type TimingId } from "@/entities/pattern/catalog/tls-handshake/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HOLD_MS = 3000;
const LAYOUT = { clientX: 112, serverX: 236, top: 40, pxPerMs: 1.3 } as const;

export type SequenceSceneId = "full12" | "full13" | "resumed13" | "replay";

function runOf(id: SequenceSceneId): SequenceRun {
  return id === "replay" ? replayRun() : connectionRun(CONNECTIONS[id]);
}

/** A chapter's connection as a sequence diagram, 1 ms of model time over 30 ms. */
export function SequenceScene({ id }: { readonly id: SequenceSceneId }) {
  const copy = COPY[useLocale()];
  const run = runOf(id);
  const slowdown = 30;
  const playMs = run.endsAt * slowdown;
  const time = useLoopTime(playMs + HOLD_MS, playMs);
  const now = Math.min(run.endsAt, time / slowdown);
  const layout: SequenceLayout = LAYOUT;
  const ended = time >= playMs;
  const last = lastSent(run.messages, now);
  const lowest = Math.max(
    ...run.messages.map(
      (item) => sequenceY(layout, item.sendAt) + (item.lines.length - 1) * lineGap(9),
    ),
    sequenceY(layout, run.endsAt),
  );
  const footY = lowest + 26;
  const outcome = id === "replay" ? copy.outcome.replay : copy.outcome[id](run.endsAt);
  return (
    <Diagram width={WIDTH} height={footY + 12} title={copy.title}>
      <Label x={layout.clientX} y={16} size={11} weight={650} tone="on">
        {copy.client}
      </Label>
      <Label x={layout.serverX} y={16} size={11} weight={650} tone="on">
        {copy.server}
      </Label>
      <Lifelines layout={layout} untilMs={run.endsAt} />
      <SequenceMessages layout={layout} messages={run.messages} now={now} lineSize={9} />
      {ended ? (
        <Label
          x={WIDTH - 8}
          y={footY}
          anchor="end"
          size={11.5}
          weight={700}
          tone={id === "replay" ? "fail" : "on"}
        >
          {outcome}
        </Label>
      ) : last ? (
        <Label x={WIDTH - 8} y={footY} anchor="end" size={10.5} tone="on">
          {copy.sends(last.from, last.lines[0] ?? "")}
        </Label>
      ) : null}
    </Diagram>
  );
}

const RUN_ORDER: readonly TimingId[] = [
  "tls2-new",
  "tls3-new",
  "tls2-resumed",
  "tls3-resumed",
  "keepalive",
];

/**
 * The recorded run: per kind of connection, the median time to first byte split into TCP
 * connect (grey), the TLS handshake (blue) and the request (ink). Rows grow one after another.
 */
export function RunScene() {
  const copy = COPY[useLocale()].run;
  const growMs = 500;
  const playMs = growMs * RUN_ORDER.length;
  const time = useLoopTime(playMs + HOLD_MS, playMs);
  const barX = 108;
  const barW = 190;
  const maxMs = 220;
  const x = (ms: number) => barX + (barW * ms) / maxMs;
  const first = 54;
  const gap = 28;
  const bottom = first + (RUN_ORDER.length - 1) * gap;
  const segments = (
    row: (typeof TLS_RUN.rows)[TimingId],
  ): { from: number; to: number; tone: Tone }[] => [
    { from: 0, to: row.connectMs, tone: "idle" },
    { from: row.connectMs, to: row.appconnectMs, tone: "probe" },
    { from: Math.max(row.connectMs, row.appconnectMs), to: row.firstByteMs, tone: "on" },
  ];
  const legend = COPY[useLocale()].legend;
  return (
    <Diagram width={WIDTH} height={bottom + 58} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} weight={650} tone="on">
        {copy.title}
      </Label>
      <Label x={8} y={28} anchor="start" size={9.5}>
        {copy.header}
      </Label>
      {RUN_ORDER.map((id, index) => {
        const row = TLS_RUN.rows[id];
        const grown = Math.min(1, Math.max(0, (time - index * growMs) / growMs));
        const limit = row.firstByteMs * grown;
        const y = first + index * gap;
        return (
          <g key={id}>
            <Label x={8} y={y} anchor="start" size={10} weight={650} tone="on">
              {copy.rows[id]}
            </Label>
            {segments(row).map((segment) => {
              const to = Math.min(segment.to, limit);
              if (to <= segment.from) return null;
              return (
                <rect
                  key={segment.tone}
                  x={x(segment.from)}
                  y={y - 6}
                  width={x(to) - x(segment.from)}
                  height={12}
                  fill={
                    segment.tone === "on"
                      ? INK
                      : segment.tone === "idle"
                        ? "#c9ccd1"
                        : toneColor(segment.tone)
                  }
                />
              );
            })}
            {grown >= 1 ? (
              <Label x={x(row.firstByteMs) + 5} y={y} anchor="start" size={9.5} mono tone="on">
                {`${row.firstByteMs}`}
              </Label>
            ) : null}
          </g>
        );
      })}
      {[
        { tone: "idle" as const, text: legend.tcp, at: 108 },
        { tone: "probe" as const, text: legend.tls, at: 160 },
        { tone: "on" as const, text: legend.data, at: 212 },
      ].map((item) => (
        <g key={item.text}>
          <rect
            x={item.at}
            y={bottom + 22}
            width={10}
            height={8}
            fill={
              item.tone === "on" ? INK : item.tone === "idle" ? "#c9ccd1" : toneColor(item.tone)
            }
          />
          <Label x={item.at + 14} y={bottom + 26} anchor="start" size={9.5}>
            {item.text}
          </Label>
        </g>
      ))}
      {time >= playMs ? (
        <Label x={WIDTH - 8} y={bottom + 46} anchor="end" size={11.5} weight={700} tone="on">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
