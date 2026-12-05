import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import cql from "@/snippets/paxos/lwt.cql?raw";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
const log = () => readFileSync(resolve(process.cwd(), "evidence/verify/paxos/lwt.log"), "utf8");

describe("paxos lwt.cql", () => {
  const statements = cql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join(" ")
    .split(";")
    .map((statement) => statement.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  it("claims a name twice with IF NOT EXISTS and hands it over with IF", () => {
    expect(statements.filter((s) => s.endsWith("IF NOT EXISTS"))).toHaveLength(2);
    expect(statements.filter((s) => / IF owner = 'client-1'$/.test(s))).toHaveLength(2);
  });

  it("is the file Cassandra 5.0 ran, applying only the first claim and the first hand-over", () => {
    const text = log();
    const sha = /snippet_sha256=([0-9a-f]{64})/.exec(text)?.[1];
    const file = readFileSync(resolve(process.cwd(), "src/snippets/paxos/lwt.cql"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(sha);
    expect(text).toContain("Cassandra 5.0.9");
    const applied = [...text.matchAll(/^\s+(True|False)\b/gm)].map((match) => match[1]);
    // Four statements from the file, then the traced UPDATE.
    expect(applied).toEqual(["True", "False", "True", "False", "True"]);
  });

  it("shows the Paxos steps in the trace of a lightweight transaction", () => {
    const text = log();
    const order = ["Promising ballot", "Accepting proposal", "Committing proposal"].map((step) =>
      text.indexOf(step),
    );
    expect(order.every((index) => index > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});
