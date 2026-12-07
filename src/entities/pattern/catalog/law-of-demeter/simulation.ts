/*
 * The scenes replay the recorded runs (recordedRuns.ts): how five clients reach a customer's
 * address, what the shipping and billing split broke, what the forwarding methods cost, and what
 * the page's ESLint rule reported. Nothing here is random; cells light up in the order they are
 * drawn.
 *
 * Thumbnail scenario (THUMBNAIL): left, five clients reaching through Order and Customer to the
 * Address; right, the same clients talking to Order only. The Address splits into two. On the
 * left all five clients turn red; on the right only Customer does. The viewer should notice that
 * the change stops where the structure is known.
 */
import {
  CHAINS_PER_CLIENT,
  CLIENTS,
  linesChanged,
  RECORDED,
  type Client,
  type Variant,
} from "@/entities/pattern/catalog/law-of-demeter/recordedRuns";

export interface ClientRow {
  readonly client: Client;
  readonly uses: "shipping" | "billing";
  /** Chains in this client's code before the split (0 in tell). */
  readonly chains: number;
  /** Whether the client's code stopped compiling when only the order package changed. */
  readonly broken: boolean;
}

export function clientRows(variant: Variant): ClientRow[] {
  const changed = new Set(RECORDED.change[variant].map((diff) => diff.file));
  return CLIENTS.map(({ name, uses }) => ({
    client: name,
    uses,
    chains: variant === "ask" ? CHAINS_PER_CLIENT[name] : 0,
    broken: changed.has(`clients/${name}/${name}.go`),
  }));
}

export interface SplitSummary {
  readonly clientCodeFiles: number;
  readonly testFiles: number;
  readonly orderFiles: number;
  readonly files: number;
  readonly added: number;
  readonly removed: number;
  readonly errors: number;
}

export function summaryOf(variant: Variant): SplitSummary {
  const diffs = RECORDED.change[variant];
  const isTest = (file: string) => file.endsWith("_test.go");
  return {
    clientCodeFiles: diffs.filter((d) => d.file.startsWith("clients/") && !isTest(d.file)).length,
    testFiles: diffs.filter((d) => isTest(d.file)).length,
    orderFiles: diffs.filter((d) => d.file.startsWith("order/")).length,
    files: diffs.length,
    ...linesChanged(diffs),
    errors: RECORDED.broken[variant].errors,
  };
}

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "ask" | "split" | "tell" | "wide" | "lint";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { shape, broken, eslint } = RECORDED;
  switch (scene) {
    case "ask":
      return ok(shape.askBefore.chainFiles === CLIENTS.length && shape.askBefore.chains3 > 0);
    case "split":
      return ok(
        clientRows("ask").every((row) => row.broken) && broken.ask.files === CLIENTS.length,
      );
    case "tell":
      return ok(
        shape.tellBefore.chains === 0 &&
          clientRows("tell").every((row) => !row.broken) &&
          broken.tell.errors === 0,
      );
    case "wide":
      return ok(
        shape.tellBefore.orderMethods > shape.askBefore.orderMethods &&
          shape.tellBefore.customerMethods > shape.askBefore.customerMethods,
      );
    case "lint":
      return ok(
        eslint.ask > 0 && eslint.example === 0 && eslint.builder > 0 && eslint.getters === 0,
      );
  }
}
