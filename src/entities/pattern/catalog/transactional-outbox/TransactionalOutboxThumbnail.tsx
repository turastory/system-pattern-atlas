import { COPY } from "@/entities/pattern/catalog/transactional-outbox/copy";
import {
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/transactional-outbox/simulation";
import {
  ACTORS,
  OUTCOME_TONE,
  packetsFor,
} from "@/entities/pattern/catalog/transactional-outbox/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import { FlowRow, TONE_FILL } from "@/shared/sim/visuals";

/** The scenario never changes, so the card computes its trace once. */
const TRACE = runScenario(THUMBNAIL_SCENARIO.params);

/**
 * The card loop: the same model and copy as the detail simulation. The polling relay dies
 * between publishing and marking the row sent, publishes again after restarting, and the
 * idempotent consumer skips the second copy.
 */
export function TransactionalOutboxThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const { state } = stateAt(TRACE, time);
  const finished = time >= TRACE.endsAt;
  return (
    <ThumbStage>
      <div className="px-0.5 pt-2">
        <FlowRow
          width={176}
          height={46}
          y={14}
          nodeWidth={31}
          nodeHeight={16}
          fontSize={6}
          nodes={ACTORS.map((actor, index) => ({
            id: actor,
            label: copy.short[actor],
            x: 18 + index * 35,
            ...(state.down.includes(actor)
              ? { badge: copy.down, badgeTone: "fail" as const }
              : actor === "broker"
                ? {
                    badge: copy.copies(state.topic),
                    badgeTone: state.topic > 1 ? ("warn" as const) : ("idle" as const),
                  }
                : actor === "consumer"
                  ? {
                      badge: copy.appliedBadge(state.applied),
                      badgeTone: state.applied > 0 ? ("ok" as const) : ("idle" as const),
                    }
                  : actor === "db" && state.order === "committed"
                    ? { badge: copy.tables.orderState.committed, badgeTone: "ok" as const }
                    : {}),
          }))}
          packets={packetsFor(TRACE, time)}
        />
      </div>
      <div className="absolute inset-x-2 bottom-2 grid gap-1 font-mono text-[7px] text-slate-700">
        <div className="truncate">outbox m-1, {copy.tables.sentAt(state.outbox === "sent")}</div>
        <div className="flex items-center gap-1">
          <span className="text-slate-500">topic</span>
          {Array.from({ length: state.topic }, (_, offset) => (
            <span
              key={offset}
              className="rounded border-l-2 bg-slate-100 px-1"
              style={{ borderLeftColor: TONE_FILL[offset > 0 ? "warn" : "ok"] }}
            >
              {offset}: m-1
            </span>
          ))}
        </div>
        <div className="flex h-3 items-center gap-1 font-sans">
          {finished ? (
            <span
              className="rounded px-1 font-semibold text-white"
              style={{ backgroundColor: TONE_FILL[OUTCOME_TONE[TRACE.outcome]] }}
            >
              {copy.outcomes[TRACE.outcome]}
            </span>
          ) : (
            <span className="text-slate-500">{copy.running}</span>
          )}
        </div>
      </div>
    </ThumbStage>
  );
}
