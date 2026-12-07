/*
 * The scenes replay the recorded compiler runs (recordedRuns.ts): which files of the lab break,
 * and how many errors each gets, when one team's model changes. Nothing here is random; the
 * order in which files light up is the order they are drawn.
 *
 * Thumbnail scenario (THUMBNAIL): two rows of six file cells, billing's three on the left and
 * shipping's three on the right, each row under its model. The same shipping change lands on
 * both rows. Top row, one shared Customer: cells on both sides turn red. Bottom row, one model per
 * context: only shipping's cells and its translator turn red. The viewer should notice that the
 * billing side of the bottom row stays untouched.
 */
import {
  errorsIn,
  LAB_FILES,
  RECORDED,
  totalErrors,
  type Change,
  type ErrorsByFile,
  type Variant,
} from "@/entities/pattern/catalog/bounded-context/recordedRuns";

export type Part = keyof typeof LAB_FILES;

/** A file cell in the scenes: where it sits and how many errors the change gave it. */
export interface FileCell {
  readonly file: string;
  readonly part: Part;
  readonly errors: number;
}

/** Billing's and shipping's files, then the translators when the variant has them. */
export function fileCells(change: Change, variant: Variant): FileCell[] {
  const errors: ErrorsByFile = RECORDED[change][variant];
  const parts: readonly Part[] =
    variant === "contexts" ? ["billing", "shipping", "boundary"] : ["billing", "shipping"];
  return parts.flatMap((part) =>
    LAB_FILES[part].map((file) => ({ file, part, errors: errors[file] ?? 0 })),
  );
}

export interface ChangeSummary {
  readonly errors: number;
  readonly files: number;
  readonly billing: number;
  readonly shipping: number;
  readonly boundary: number;
}

export function summaryOf(change: Change, variant: Variant): ChangeSummary {
  const errors = RECORDED[change][variant];
  return {
    errors: totalErrors(errors),
    files: Object.keys(errors).length,
    billing: errorsIn(errors, "billing"),
    shipping: errorsIn(errors, "shipping"),
    boundary: errorsIn(errors, "boundary"),
  };
}

/** Each field of the shared Customer and the teams that read it. */
export function fieldUse(): { field: string; billing: boolean; shipping: boolean }[] {
  return RECORDED.sharedFields.map((field) => ({
    field,
    billing: (RECORDED.usedBy.billing as readonly string[]).includes(field),
    shipping: (RECORDED.usedBy.shipping as readonly string[]).includes(field),
  }));
}

export const THUMBNAIL = { change: "addresses", periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "shared" | "changeShared" | "changeContexts" | "language" | "translate";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  switch (scene) {
    case "shared": {
      const use = fieldUse();
      return ok(
        use.some((item) => item.billing && item.shipping) && use.some((item) => !item.shipping),
      );
    }
    case "changeShared":
      return ok(summaryOf("addresses", "shared").billing > 0);
    case "changeContexts":
      return ok(summaryOf("addresses", "contexts").billing === 0);
    case "language":
      // Billing's address field and shipping's are different fields of different models.
      return ok(
        (RECORDED.usedBy.billing as readonly string[]).includes("address") &&
          (RECORDED.usedBy.shipping as readonly string[]).includes("address"),
      );
    case "translate": {
      const rename = summaryOf("rename", "contexts");
      return ok(rename.errors === rename.boundary && rename.billing + rename.shipping === 0);
    }
  }
}
