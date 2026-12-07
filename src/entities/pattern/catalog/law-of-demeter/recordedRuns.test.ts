import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  CHAINS_PER_CLIENT,
  CLIENTS,
  ORDER_FORWARDERS,
  RECORDED,
} from "@/entities/pattern/catalog/law-of-demeter/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/law-of-demeter/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
const fields = (key: string): Record<string, number> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => /^[a-z_0-9]+=[0-9]+$/.test(pair))
      .map((pair) => {
        const eq = pair.indexOf("=");
        return [pair.slice(0, eq), Number(pair.slice(eq + 1))];
      }),
  );
const list = (key: string): string => /list=(\S*)/.exec(meta[key] ?? "")?.[1] ?? "";

describe("law-of-demeter recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.eslint).toBe(RECORDED.eslintVersion);
  });

  it("counts chains, lines and methods before the split", () => {
    for (const [key, row] of [
      ["shape_ask-before", RECORDED.shape.askBefore],
      ["shape_tell-before", RECORDED.shape.tellBefore],
    ] as const)
      expect(fields(key), key).toEqual({
        client_chains: row.chains,
        client_chains3: row.chains3,
        client_chain_files: row.chainFiles,
        client_lines: row.clientLines,
        order_chains: 0,
        order_lines: row.orderLines,
        order_methods: row.orderMethods,
        customer_methods: row.customerMethods,
        order_forwarders: row.orderForwarders,
        customer_forwarders: row.customerForwarders,
      });
    const chains = Object.values(CHAINS_PER_CLIENT).reduce((sum, n) => sum + n, 0);
    expect(chains).toBe(RECORDED.shape.askBefore.chains);
    expect(ORDER_FORWARDERS).toHaveLength(RECORDED.shape.tellBefore.orderForwarders);
    expect(CLIENTS).toHaveLength(RECORDED.shape.askBefore.chainFiles);
  });

  it("records the diff of the split", () => {
    for (const variant of ["ask", "tell"] as const)
      expect(list(`change_${variant}`)).toBe(
        RECORDED.change[variant].map((d) => `${d.file}:+${d.added}-${d.removed}`).join(","),
      );
  });

  it("records the compile errors with the old clients", () => {
    for (const variant of ["ask", "tell"] as const)
      expect(fields(`broken_${variant}`), variant).toEqual(RECORDED.broken[variant]);
    expect(list("broken_ask")).toBe(
      CLIENTS.map((c) => `clients/${c.name}/${c.name}.go`)
        .toSorted()
        .join(","),
    );
  });

  it("passes go vet and go test in every state", () => {
    for (const state of ["ask-before", "ask-after", "tell-before", "tell-after"])
      expect(meta[`test_${state}`], state).toBe("PASS");
  });

  it("records the ESLint reports", () => {
    for (const [name, reports] of Object.entries(RECORDED.eslint))
      expect(meta[`eslint_${name}`], name).toBe(`reports=${reports}`);
  });
});
