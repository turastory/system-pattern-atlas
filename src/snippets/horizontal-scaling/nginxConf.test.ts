import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import conf from "@/snippets/horizontal-scaling/nginx.conf?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/horizontal-scaling/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find(
    (cells) => cells[0] === "hs/nginx-check" && cells[5] === node && cells[6] === metric,
  )?.[7] ?? "";

describe("horizontal-scaling nginx.conf", () => {
  it("is the file nginx -t accepted and every recorded run went through", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/horizontal-scaling/nginx.conf"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "nginx_conf_sha256"));
    expect(cell("lb", "nginx_t")).toContain("syntax is ok");
    expect(cell("lb", "nginx_t")).toContain("test is successful");
    expect(cell("lb", "nginx_version")).toMatch(/nginx\/1\.\d+\.\d+/);
  });

  it("balances over every instance behind one name with reused connections", () => {
    expect(conf).toMatch(/upstream app \{[^}]*server app:8080;[^}]*keepalive 64;/s);
    expect(conf).not.toMatch(/^\s*ip_hash;/m);
    expect(conf).toContain('proxy_set_header Connection "";');
    expect(conf).toContain("proxy_http_version 1.1;");
  });
});
