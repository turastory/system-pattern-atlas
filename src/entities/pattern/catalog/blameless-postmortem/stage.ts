import type { COPY } from "@/entities/pattern/catalog/blameless-postmortem/copy";
import {
  RECURRENCE_WEEK,
  type FollowUp,
  type IncidentEventKind,
  type ItemId,
} from "@/entities/pattern/catalog/blameless-postmortem/simulation";
import type { Tone } from "@/shared/sim/palette";
import type { PlannedItem } from "@/snippets/blameless-postmortem/postmortem";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

type Copy = (typeof COPY)[keyof typeof COPY];

export const EVENT_TONE: Record<IncidentEventKind, Tone> = {
  push: "probe",
  pending: "block",
  firing: "fail",
  rollback: "on",
};

/** One row per action item at `week`: closed up to its close week, open (dashed) up to now. */
export function itemRows(followUp: FollowUp, week: number) {
  return followUp.items.map((item) => {
    const closedAt = followUp.closedWeek[item.id] ?? null;
    const closed = closedAt !== null && closedAt <= week;
    return { item, closed, to: closed ? (closedAt ?? week) : week };
  });
}

/** "P0 통합 테스트": priority, when there is one, before the item's short name. */
export function itemLabel(copy: Copy, item: PlannedItem): string {
  const name = copy.item[item.id as ItemId];
  return item.priority ? `${item.priority} ${name}` : name;
}

/** The week-6 outcome. */
export function outcomeText(copy: Copy, followUp: FollowUp): string {
  if (followUp.blocked) return copy.outcome.blocked();
  if (followUp.closedByRecurrence.some((id) => id.startsWith("A")))
    return copy.outcome.smaller(Math.round(followUp.recurrenceFailed / 10) * 10);
  return copy.outcome.repeat(followUp.recurrenceFailed);
}

/** The caption while the weeks play: the latest item closed, or the recurrence. */
export function weekCaption(copy: Copy, followUp: FollowUp, week: number): string {
  if (week >= RECURRENCE_WEEK) return copy.recurrence;
  const closed = followUp.items
    .map((item) => ({ item, at: followUp.closedWeek[item.id] ?? null }))
    .filter(
      (entry): entry is { item: PlannedItem; at: number } => entry.at !== null && entry.at <= week,
    )
    .sort((a, b) => a.at - b.at)
    .at(-1);
  return closed ? copy.closed(copy.item[closed.item.id as ItemId]) : "";
}
