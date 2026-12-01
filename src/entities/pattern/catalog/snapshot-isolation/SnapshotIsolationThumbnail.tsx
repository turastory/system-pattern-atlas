import { COPY } from "@/entities/pattern/catalog/snapshot-isolation/copy";
import {
  runFor,
  THUMBNAIL,
  thumbnailCursor,
} from "@/entities/pattern/catalog/snapshot-isolation/simulation";
import {
  liveOutcome,
  outcomeTone,
  shownView,
  snapshotBand,
  stepTone,
  storeAt,
} from "@/entities/pattern/catalog/snapshot-isolation/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Node, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { GRID, INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = runFor(THUMBNAIL.params);
const LANE_Y: Readonly<Record<string, number>> = { T1: 20, T2: 47 };
const laneY = (session: string) => LANE_Y[session] ?? 0;
const stepX = (n: number) => 36 + (n - 1) * 18.6;
const BOX = { x: 12, y: 72, w: 38, h: 18, gap: 8 };

/**
 * The card loop: PostgreSQL 17 REPEATABLE READ, both read x = 10, T1 writes 11, T2's write
 * waits and fails with 40001 once T1 commits. T2's snapshot band and tag stay on 10.
 */
export function SnapshotIsolationThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const cursor = thumbnailCursor(time);
  const store = storeAt(RUN, cursor);
  const outcome = liveOutcome(RUN, cursor);
  const failed = outcome.kind === "first-updater";
  const versions = store.rows[0]?.versions ?? [];

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(["T1", "T2"] as const).map((session) => {
            const band = snapshotBand(RUN, session, cursor, store.readView);
            if (!band) return null;
            const from = stepX(band.from) - 9;
            return (
              <rect
                key={session}
                x={from}
                y={laneY(session) - 9}
                width={stepX(band.to) + 9 - from}
                height={18}
                rx={9}
                fill={ROLE_FILL.store}
                stroke={GRID}
                strokeWidth={0.8}
              />
            );
          })}
          {(["T1", "T2"] as const).map((session) => (
            <TxLane
              key={session}
              x={4}
              y={laneY(session)}
              w={168}
              label={session}
              chipWidth={19}
              fontSize={7.5}
              tone={
                session === "T2" && (failed || outcome.kind === "waiting") ? "block" : undefined
              }
            />
          ))}
          {RUN.steps.map((step, index) => (
            <StepBadge
              key={index}
              x={stepX(index + 1)}
              y={laneY(step.session)}
              n={index + 1}
              r={index + 1 === cursor ? 7.5 : 6}
              tone={stepTone(shownView(RUN, index, cursor))}
            />
          ))}
          <Node x={56} y={88} w={100} h={40} radius={6} role="store" />
          {versions.map((version, index) => {
            const x = BOX.x + index * (BOX.w + BOX.gap);
            const state = version.mark ? STATE.block : null;
            const readers = store.readers.filter((reader) => reader.version === index);
            return (
              <g key={version.step}>
                <rect
                  x={x}
                  y={BOX.y}
                  width={BOX.w}
                  height={BOX.h}
                  rx={3}
                  fill={state ? state.soft : PAPER}
                  stroke={state ? state.strong : version.status === "uncommitted" ? INK : WIRE}
                  strokeWidth={1}
                  strokeDasharray={version.status === "uncommitted" ? "3 2" : undefined}
                />
                <text
                  x={x + BOX.w / 2}
                  y={BOX.y + BOX.h / 2 + 0.5}
                  fontSize={9}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={state ? state.ink : INK}
                  className="font-mono"
                >
                  {version.value}
                </text>
                {readers.map((reader, at) => (
                  <g key={reader.session}>
                    <rect
                      x={x + 1 + at * 19}
                      y={BOX.y + BOX.h + 1.5}
                      width={17}
                      height={11}
                      rx={5.5}
                      fill={ROLE_FILL.store}
                      stroke={GRID}
                      strokeWidth={0.8}
                    />
                    <text
                      x={x + 9.5 + at * 19}
                      y={BOX.y + BOX.h + 7}
                      fontSize={6}
                      fontWeight={700}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={INK}
                      className="font-mono"
                    >
                      {reader.session}
                    </text>
                  </g>
                ))}
              </g>
            );
          })}
          <ValueLabel
            x={140}
            y={90}
            size={15}
            captionSize={8}
            caption={copy.thumb.error}
            value={failed ? outcome.code : "-"}
            tone={failed ? outcomeTone(outcome) : "idle"}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
