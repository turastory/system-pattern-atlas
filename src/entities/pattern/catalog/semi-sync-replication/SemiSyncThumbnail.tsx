import { COPY } from "@/entities/pattern/catalog/semi-sync-replication/copy";
import {
  phaseAt,
  runTimeAt,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
  timelineOf,
} from "@/entities/pattern/catalog/semi-sync-replication/simulation";
import { bandTone, opTone, timeX } from "@/entities/pattern/catalog/semi-sync-replication/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCENE = timelineOf(THUMBNAIL_SCENE);
const APP_Y = 34;
const REPLICA_Y = 80;
const X0 = 42;
const X1 = 170;

/**
 * The card loop: the recorded MySQL timeout run. With both replicas paused, commit 1 waits for an
 * acknowledgment until the 2 s timeout, then the source runs async and the next commits return
 * at once.
 */
export function SemiSyncThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = runTimeAt(SCENE, elapsed, THUMBNAIL_SCENARIO.playMs);
  const x = (at: number) => timeX(SCENE, at, X0, X1);
  const paused = SCENE.bands.find((band) => band.kind === "paused")!;
  const async = SCENE.bands.find((band) => band.kind === "async")!;
  const [first, ...rest] = SCENE.ops;
  const firstPhase = phaseAt(first!, now);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {now >= paused.from ? (
            <rect
              x={x(paused.from)}
              y={REPLICA_Y - 8}
              width={Math.max(1, x(Math.min(now, paused.to)) - x(paused.from))}
              height={16}
              fill={STATE[bandTone("paused")].soft}
              stroke={STATE[bandTone("paused")].strong}
              strokeWidth={0.7}
              strokeDasharray="3 2"
            />
          ) : null}
          {now >= async.from ? (
            <Label
              x={x(async.from) + 4}
              y={APP_Y + 16}
              anchor="start"
              size={8}
              weight={650}
              tone="block"
            >
              {copy.thumb.async}
            </Label>
          ) : null}
          <TxLane x={4} y={APP_Y} w={166} label={copy.lane.app} chipWidth={34} fontSize={7} />
          <TxLane
            x={4}
            y={REPLICA_Y}
            w={166}
            label={copy.lane.replicas}
            chipWidth={34}
            fontSize={6.5}
          />
          {SCENE.ops.map((op) => {
            const phase = phaseAt(op, now);
            if (phase === "pending") return null;
            const from = x(op.from);
            const to = Math.max(from + 2, x(Math.min(now, op.to)));
            const tone = op === first && phase === "running" ? "block" : opTone(op, phase);
            return (
              <rect
                key={op.id}
                x={from}
                y={APP_Y - 5}
                width={to - from}
                height={10}
                rx={2.5}
                fill={tone === "block" ? STATE.block.soft : "white"}
                stroke={toneColor(tone)}
                strokeWidth={1.2}
              />
            );
          })}
          {firstPhase === "running" ? (
            <Label x={X0 + 2} y={APP_Y - 12} anchor="start" size={8} weight={600} tone="block">
              {copy.thumb.wait}
            </Label>
          ) : null}
          {rest.length > 0 && phaseAt(rest.at(-1)!, now) === "done" ? (
            <Label x={170} y={104} anchor="end" size={9} weight={700} tone="block">
              {copy.outcome.timeout}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
