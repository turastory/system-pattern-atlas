import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import conf from "@/snippets/http-keep-alive/nginx.conf?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/http-keep-alive/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find((cells) => cells[5] === node && cells[6] === metric)?.[7];
const code = conf
  .split("\n")
  .filter((line) => !line.trim().startsWith("#"))
  .join("\n");

/** The text of the server block that listens on `port`. */
function server(port: number): string {
  const start = code.indexOf(`listen ${port};`);
  const end = code.indexOf("server {", start);
  return code.slice(start, end < 0 ? undefined : end);
}

describe("http-keep-alive nginx.conf", () => {
  it("is the file nginx ran in the recorded runs, and nginx -t accepted it", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/http-keep-alive/nginx.conf"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "snippet_sha256"));
    expect(cell("nginx", "config_test")).toContain("test is successful");
  });

  it("keeps no upstream connections on 8080 and reuses them on 8081", () => {
    expect(code).toMatch(/upstream backend_plain \{[^}]*keepalive 0;/);
    expect(code).toMatch(/upstream backend_pooled \{[^}]*keepalive 16;/);
    expect(server(8080)).toContain("proxy_http_version 1.0;");
    expect(server(8080)).toContain("proxy_pass http://backend_plain;");
    for (const port of [8081, 8082, 8083]) {
      expect(server(port)).toContain("proxy_pass http://backend_pooled;");
      expect(server(port)).toContain("proxy_http_version 1.1;");
      expect(server(port)).toContain('proxy_set_header Connection "";');
    }
  });

  it("closes idle client connections after 1 s on 8082 and after 50 requests on 8083", () => {
    expect(server(8082)).toContain("keepalive_timeout 1s;");
    expect(server(8083)).toContain("keepalive_requests 50;");
  });
});
