import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/leaky-bucket/nginx.conf?raw";
import { NginxLimitReq, type NginxConfig } from "@/snippets/leaky-bucket/leakyBucket";

/*
 * nginx itself checks this file in research/verify/leaky-bucket/run.sh (nginx -t, then 10
 * parallel requests per location on nginx:1.29.3-alpine); the recorded run is in
 * evidence/verify/leaky-bucket/results.txt. This test reads the directives the way the docs define
 * them (https://nginx.org/en/docs/http/ngx_http_limit_req_module.html, read 2026-12-03) and checks
 * that the TypeScript model gives the outcome nginx gave.
 */

const zones = new Map(
  [...config.matchAll(/limit_req_zone \S+ zone=(\w+):\d+m rate=(\d+)r\/s;/g)].map((m) => [
    m[1]!,
    Number(m[2]),
  ]),
);
const locations = [
  ...config.matchAll(
    /location (\S+) \{\s*limit_req zone=(\w+) burst=(\d+)(?: (nodelay|delay=(\d+)))?;/g,
  ),
].map((m): { path: string; config: NginxConfig } => ({
  path: m[1]!,
  config: {
    rate: zones.get(m[2]!) ?? NaN,
    burst: Number(m[3]),
    ...(m[4] === "nodelay" ? { delay: "nodelay" as const } : m[5] ? { delay: Number(m[5]) } : {}),
  },
}));

const RESULTS = readFileSync(
  resolve(process.cwd(), "evidence/verify/leaky-bucket/results.txt"),
  "utf8",
);

/** Status and seconds of each recorded response for `path`. */
function recorded(path: string): { code: number; seconds: number }[] {
  const block = RESULTS.split(`path=${path}\n`)[1]?.split("summary")[0] ?? "";
  return block
    .trim()
    .split("\n")
    .map((line) => line.split(" "))
    .map(([code, seconds]) => ({ code: Number(code), seconds: Number(seconds) }));
}

describe("leaky bucket nginx.conf", () => {
  it("gives every location its own zone at 5r/s with burst=5", () => {
    expect(locations.map((l) => l.path)).toEqual(["/api/", "/search/", "/upload/"]);
    expect(new Set(locations.map((l) => l.config.rate))).toEqual(new Set([5]));
    expect(new Set(locations.map((l) => l.config.burst))).toEqual(new Set([5]));
    expect(config).toMatch(/limit_req_status 429;/);
  });

  it.each(["/api/", "/search/", "/upload/"])(
    "%s: the model predicts what nginx 1.29.3 did",
    (path) => {
      const location = locations.find((l) => l.path === path)!;
      const limiter = new NginxLimitReq(location.config);
      const model = Array.from({ length: 10 }, () => limiter.offer(0));
      const nginx = recorded(path);
      expect(nginx).toHaveLength(10);
      expect(nginx.filter((r) => r.code === 429)).toHaveLength(
        model.filter((d) => d.status === "reject").length,
      );
      const modelDelays = model
        .filter((d) => d.status !== "reject")
        .map((d) => d.delayMs / 1000)
        .toSorted((a, b) => a - b);
      const nginxDelays = nginx.filter((r) => r.code === 200).map((r) => r.seconds);
      nginxDelays.forEach((seconds, i) => expect(seconds).toBeCloseTo(modelDelays[i]!, 1));
    },
  );
});
