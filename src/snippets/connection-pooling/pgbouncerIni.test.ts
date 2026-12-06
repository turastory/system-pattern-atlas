import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import ini from "@/snippets/connection-pooling/pgbouncer.ini?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/connection-pooling/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (run: string, node: string, metric: string) =>
  rows.find((cells) => cells[0] === run && cells[5] === node && cells[6] === metric)?.[7] ?? "";

const settings = Object.fromEntries(
  ini
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith(";") && !line.startsWith("["))
    .map((line) => line.split("=").map((part) => part.trim()) as [string, string]),
);

describe("connection-pooling pgbouncer.ini", () => {
  // cp/conf-recheck started PgBouncer again after a comment-only edit to this file.
  it("is the file PgBouncer 1.26 started with in the recorded recheck", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/connection-pooling/pgbouncer.ini"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(
      cell("cp/conf-recheck", "file", "snippet_sha256"),
    );
    expect(cell("cp/conf-recheck", "bouncer", "version")).toMatch(/^PgBouncer 1\.26\./);
    expect(cell("cp/conf-recheck", "bouncer", "running")).toBe("yes");
    expect(cell("cp/connect", "bouncer", "version")).toMatch(/^PgBouncer 1\.26\./);
  });

  it("pools by transaction and served 200 clients with 10 server connections", () => {
    expect(settings).toMatchObject({
      pool_mode: "transaction",
      default_pool_size: "10",
      max_client_conn: "500",
      auth_type: "scram-sha-256",
    });
    expect(cell("cp/bouncer-200", "client", "clients_connected")).toBe("200");
    expect(cell("cp/bouncer-200", "pg", "backends_max")).toBe(settings.default_pool_size);
  });
});
