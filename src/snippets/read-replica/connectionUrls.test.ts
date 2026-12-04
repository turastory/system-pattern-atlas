import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/read-replica/read-replica.env?raw";

/**
 * Connection parameters and values from the PostgreSQL 17 docs, 32.1.2 Parameter Key Words:
 * https://www.postgresql.org/docs/17/libpq-connect.html (read 2026-12-04). load_balance_hosts
 * exists from PostgreSQL 16. The two URLs also connected psql 17 to postgres:17.12 in
 * research/verify/read-replica/run.mjs (recorded in results.tsv with the hosts renamed).
 */
const PARAMETERS: Record<string, readonly string[] | null> = {
  target_session_attrs: ["any", "read-write", "read-only", "primary", "standby", "prefer-standby"],
  load_balance_hosts: ["disable", "random"],
  connect_timeout: null,
};

/** KEY=postgresql://... lines, without comments. */
const urls = new Map(
  config
    .split("\n")
    .filter((line) => /^[A-Z_]+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)] as const),
);

/** Query parameters of a multi-host URL, which WHATWG URL does not parse. */
const paramsOf = (url: string | undefined) => new URLSearchParams(url?.split("?")[1] ?? "");

function recordedUrls(): string[] {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/read-replica/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  const step = header.indexOf("step");
  const value = header.indexOf("value");
  return lines.filter((cells) => cells[step] === "url").map((cells) => cells[value] ?? "");
}

describe("read-replica connection URLs", () => {
  it("defines a write URL and a read URL", () => {
    expect([...urls.keys()]).toEqual(["DATABASE_URL", "DATABASE_READ_URL"]);
  });

  it("uses only documented libpq parameters and values", () => {
    for (const url of urls.values()) {
      for (const [key, value] of paramsOf(url)) {
        expect(Object.keys(PARAMETERS)).toContain(key);
        const allowed = PARAMETERS[key];
        if (allowed) expect(allowed).toContain(value);
        else expect(value).toMatch(/^\d+$/);
      }
    }
    expect(paramsOf(urls.get("DATABASE_URL")).get("target_session_attrs")).toBe("read-write");
    expect(paramsOf(urls.get("DATABASE_READ_URL")).get("load_balance_hosts")).toBe("random");
  });

  it("is what the recorded run connected with, hosts renamed to the containers", () => {
    const renamed = [...urls.values()].map((url) =>
      url
        .replace("app@", "postgres@")
        .replace(/pg([0-2]):5432/g, "rr-pg$1:5432")
        .replace("/app?", "/postgres?"),
    );
    expect(recordedUrls().sort()).toEqual(renamed.sort());
  });
});
