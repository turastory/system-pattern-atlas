import { responseOf, type Level, type Scheme } from "@/snippets/incident-severity/severity";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/**
 * A level's colour says what it sets off, the same in both schemes: red when an incident
 * commander is paged, amber for any other page now, blue for a low-urgency page, grey when
 * nobody is paged before working hours or a ticket.
 */
export function levelTone(scheme: Scheme, level: Level): Tone {
  const response = responseOf(scheme, level);
  if (response.commander) return "fail";
  if (response.channel === "low-urgency") return "probe";
  if (response.pageNow) return "block";
  return "idle";
}
