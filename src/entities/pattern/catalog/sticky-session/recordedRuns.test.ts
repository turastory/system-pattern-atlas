import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/sticky-session/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const lines = readFileSync(
  resolve(process.cwd(), "evidence/verify/sticky-session/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const meta = Object.fromEntries(lines.filter((cells) => cells.length === 2));
const header = lines.find((cells) => cells[0] === "scenario") ?? [];
const rows = Object.fromEntries(
  lines
    .filter((cells) => cells.length === header.length && cells[0] !== "scenario")
    .map((cells) => [
      `${cells[0]}/${cells[1]}`,
      Object.fromEntries(header.map((name, i) => [name, cells[i] ?? ""])),
    ]),
);
const byBackend = (text: string | undefined) =>
  Object.fromEntries(
    (text ?? "").split(",").map((pair) => {
      const [name, count] = pair.split(":");
      return [name, Number(count)];
    }),
  );

describe("sticky-session recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.nginx_version).toBe(RECORDED.nginxVersion);
    expect(meta.envoy_image).toBe(RECORDED.envoyImage);
    expect(meta.redis_version).toBe(RECORDED.redisVersion);
    expect(meta.envoy_validate).toContain("OK");
  });

  it.each(Object.entries(RECORDED.rows))("copies %s", (id, expected) => {
    const got = rows[id];
    expect(got, id).toBeDefined();
    expect(byBackend(got?.by_backend)).toEqual(expected.byBackend);
    expect(Number(got?.requests)).toBe(expected.requests);
    expect(Number(got?.unauthorized)).toBe(expected.unauthorized);
    expect(Number(got?.users_401)).toBe(expected.users401);
    expect(Number(got?.moved)).toBe(expected.moved);
    expect(Number(got?.p50_ms)).toBe(expected.p50Ms);
    expect(Number(got?.errors)).toBe(0);
  });

  it("lost exactly the sessions of c's users when c was removed", () => {
    const home = byBackend(rows["cookie-remove/1"]?.users_home);
    expect(home.c).toBe(RECORDED.cookieRemoveUsersOnC);
    expect(RECORDED.rows["cookie-remove/2"].users401).toBe(RECORDED.cookieRemoveUsersOnC);
  });

  it("every user of the round robin run without a store got a 401", () => {
    expect(RECORDED.rows["none-memory/1"].users401).toBe(RECORDED.users);
  });
});
