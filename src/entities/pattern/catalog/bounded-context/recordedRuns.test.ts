import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  errorsIn,
  RECORDED,
  totalErrors,
  type ErrorsByFile,
} from "@/entities/pattern/catalog/bounded-context/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/bounded-context/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => pair.includes("="))
      .map((pair) => {
        const eq = pair.indexOf("=");
        return [pair.slice(0, eq), pair.slice(eq + 1)];
      }),
  );
const errorsOf = (key: string): ErrorsByFile =>
  Object.fromEntries(
    (fields(key).list ?? "")
      .split(",")
      .filter(Boolean)
      .map((item) => {
        const [file, count] = item.split(":");
        return [file, Number(count)];
      }),
  );

describe("bounded-context recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.typescript).toBe(RECORDED.typescript);
    expect(meta.node).toBe(RECORDED.node);
  });

  it("starts from two variants that compile", () => {
    expect(fields("baseline_shared").errors).toBe("0");
    expect(fields("baseline_contexts").errors).toBe("0");
  });

  it("copies the errors per file after each change", () => {
    for (const change of ["addresses", "rename"] as const)
      for (const variant of ["shared", "contexts"] as const) {
        const key = `change_${change}_${variant}`;
        expect(errorsOf(key), key).toEqual(RECORDED[change][variant]);
        expect(Number(fields(key).errors), key).toBe(totalErrors(RECORDED[change][variant]));
        expect(Number(fields(key).billing), key).toBe(
          errorsIn(RECORDED[change][variant], "billing"),
        );
        expect(Number(fields(key).shipping), key).toBe(
          errorsIn(RECORDED[change][variant], "shipping"),
        );
        expect(Number(fields(key).boundary), key).toBe(
          errorsIn(RECORDED[change][variant], "boundary"),
        );
      }
  });

  it("copies the field counts", () => {
    expect(fields("shared_fields").list).toBe(RECORDED.sharedFields.join(","));
    expect(fields("shared_used_billing").list).toBe(RECORDED.usedBy.billing.join(","));
    expect(fields("shared_used_shipping").list).toBe(RECORDED.usedBy.shipping.join(","));
    expect(fields("shared_used_both").list).toBe("name,address");
    expect(Number(fields("contexts_model_BillingAccount").fields)).toBe(
      RECORDED.contextModels.BillingAccount,
    );
    expect(Number(fields("contexts_model_Recipient").fields)).toBe(
      RECORDED.contextModels.Recipient,
    );
    expect(Number(fields("contexts_model_CustomerRegistered").fields)).toBe(
      RECORDED.contextModels.CustomerRegistered,
    );
    expect(fields("contexts_translators")).toMatchObject({
      files: String(RECORDED.translators.files),
      lines: String(RECORDED.translators.lines),
    });
  });
});
