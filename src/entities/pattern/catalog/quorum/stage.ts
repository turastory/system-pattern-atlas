import type { NodeView, Request } from "@/entities/pattern/catalog/quorum/simulation";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** Centre x of node `index` of `count`, spread evenly between `x0` and `x1`. */
export function nodeX(index: number, count: number, x0: number, x1: number): number {
  if (count === 1) return (x0 + x1) / 2;
  return x0 + (index * (x1 - x0)) / (count - 1);
}

/**
 * Tone of a node box: a stopped node is grey, a cut-off one amber; a live node the request is
 * using takes the request's tone once answered, otherwise it stays plain.
 */
export function nodeTone(
  node: NodeView,
  request: Request | undefined,
  answered: boolean,
): "idle" | "on" | "block" | "fail" | "probe" {
  if (node.state === "down") return "idle";
  if (node.state === "cut") return "block";
  if (request && answered && request.touches.includes(node.id) && request.tone !== "on")
    return request.tone;
  return "on";
}

/** Whether `node` is the one the client sent the request to. */
export function isCoordinator(node: NodeView, request: Request | undefined): boolean {
  return request?.via === node.id;
}
