import type { COPY } from "@/entities/pattern/catalog/bad-config-push/copy";
import type { NodeStatus, Phase } from "@/entities/pattern/catalog/bad-config-push/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** Centre x of every server, left to right in push order, with a wider gap between waves. */
export function serverXs(
  waves: readonly number[],
  { x0, step, gap }: { readonly x0: number; readonly step: number; readonly gap: number },
): number[] {
  let x = x0;
  return waves.flatMap((size, wave) =>
    Array.from({ length: size }, (_, slot) => {
      if (slot === 0 && wave > 0) x += gap;
      const at = x;
      x += step;
      return at;
    }),
  );
}

/** A server's state tone: red when failed, blue when it refused the config and kept the old one. */
export function statusTone(status: NodeStatus): Tone | undefined {
  if (status === "failed") return "fail";
  if (status === "rejected") return "probe";
  return undefined;
}

/** The config version a server runs: a failed server is running the new one. */
export const versionOf = (status: NodeStatus) =>
  status === "new" || status === "failed" ? "v2" : "v1";

type Copy = (typeof COPY)[keyof typeof COPY];

/** The caption for where the push is. */
export function phaseText(copy: Copy, phase: Phase, waves: number): string {
  switch (phase.kind) {
    case "idle":
      return copy.phase.idle;
    case "pushing":
      return waves === 1 ? copy.phase.pushingAll : copy.phase.pushing(phase.wave + 1);
    case "baking":
      return copy.phase.baking(phase.wave + 1);
    case "halted":
      return copy.phase.halted;
    case "rolledBack":
      return copy.phase.rolledBack;
    case "done":
      return copy.phase.done;
  }
}
