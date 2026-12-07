import { COPY } from "@/entities/pattern/catalog/pod-disruption-budget/copy";
import { AGENT, SERVER, THUMB } from "@/entities/pattern/catalog/pod-disruption-budget/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 4_800;
const PERIOD_MS = PLAY_MS + 1_600;
const STILL_AT_MS = PLAY_MS + 100;

const NODE_A = { x: 12, y: 18, w: 66, h: 58 };
const NODE_B = { x: 98, y: 18, w: 66, h: 58 };
const POD = 16;
const BAR_Y = 104;
const BAR_X0 = 12;
const BAR_X1 = 164;
/** How long a 429 stays on the card, in run time. */
const FLASH_MS = 1_500;

type Slot = { readonly color: string; readonly ready: boolean };

function pods(node: typeof NODE_A, slots: readonly Slot[]) {
  return slots.map((slot, i) => {
    const x = node.x + 6 + (i % 3) * (POD + 4);
    const y = node.y + 14 + Math.floor(i / 3) * (POD + 4);
    return (
      <rect
        key={i}
        x={x}
        y={y}
        width={POD}
        height={POD}
        rx={2}
        fill={slot.ready ? slot.color : ROLE_FILL.service}
        stroke={slot.color}
        strokeWidth={0.9}
        strokeDasharray={slot.ready ? undefined : "2 1.5"}
      />
    );
  });
}

/**
 * The card loop of pdb/max1: three grey Pods on the drained node; a drain moves them to the other
 * node one at a time (blue when Ready, dashed while starting or terminating). "429" shows while
 * the budget refuses, and the strip below counts Ready Pods, never below two.
 */
export function PodDisruptionBudgetThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const buckets = THUMB.readyAgent.length;
  const endMs = buckets * THUMB.bucketMs;
  const now = Math.min(1, elapsed / PLAY_MS) * endMs;
  const index = Math.min(buckets - 1, Math.floor(now / THUMB.bucketMs));
  const refusing = THUMB.refused.some(
    (ms) => now >= THUMB.drainMs + ms && now < THUMB.drainMs + ms + FLASH_MS,
  );
  const ready = THUMB.readyAgent[index]! + THUMB.readyServer[index]!;
  const step = (BAR_X1 - BAR_X0) / buckets;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {[NODE_A, NODE_B].map((node, i) => (
            <rect
              key={i}
              x={node.x}
              y={node.y}
              width={node.w}
              height={node.h}
              rx={3}
              fill="none"
              stroke={i === 0 && now >= THUMB.drainMs ? WIRE : INK}
              strokeWidth={0.8}
              strokeDasharray={i === 0 && now >= THUMB.drainMs ? "3 2" : undefined}
            />
          ))}
          {pods(NODE_A, [
            ...Array.from({ length: THUMB.readyAgent[index]! }, () => ({
              color: AGENT,
              ready: true,
            })),
            ...Array.from({ length: THUMB.terminating[index]! }, () => ({
              color: AGENT,
              ready: false,
            })),
          ])}
          {pods(NODE_B, [
            ...Array.from({ length: THUMB.readyServer[index]! }, () => ({
              color: SERVER,
              ready: true,
            })),
            ...Array.from({ length: THUMB.unready[index]! }, () => ({
              color: SERVER,
              ready: false,
            })),
          ])}
          {refusing ? (
            <Label
              x={(NODE_A.x + NODE_A.w + NODE_B.x) / 2}
              y={NODE_A.y + NODE_A.h / 2 + 3}
              size={8}
              mono
              weight={700}
              tone="fail"
            >
              429
            </Label>
          ) : null}
          <line x1={BAR_X0} x2={BAR_X1} y1={BAR_Y} y2={BAR_Y} stroke={WIRE} strokeWidth={0.8} />
          {Array.from({ length: index + 1 }, (_, i) =>
            Array.from({ length: THUMB.readyAgent[i]! + THUMB.readyServer[i]! }, (_, c) => (
              <rect
                key={`${i}-${c}`}
                x={BAR_X0 + i * step}
                y={BAR_Y - (c + 1) * 4}
                width={Math.max(1, step - 0.6)}
                height={3.2}
                fill={c < THUMB.readyAgent[i]! ? AGENT : SERVER}
              />
            )),
          )}
          <Label
            x={BAR_X1}
            y={BAR_Y - 20}
            anchor="end"
            size={8}
            mono
            tone={ready < 2 ? "fail" : "on"}
          >
            {copy.thumb.ready(ready)}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
