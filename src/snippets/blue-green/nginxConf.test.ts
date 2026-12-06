import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import conf from "@/snippets/blue-green/nginx.conf?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(resolve(process.cwd(), "evidence/verify/blue-green/results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find(
    (cells) => cells[0] === "bg/nginx-check" && cells[5] === node && cells[6] === metric,
  )?.[7] ?? "";

describe("blue-green nginx.conf", () => {
  it("is the file nginx -t accepted, both as written and switched to green", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/blue-green/nginx.conf"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "nginx_conf_sha256"));
    for (const metric of ["nginx_t", "nginx_t_green"]) {
      expect(cell("lb", metric)).toContain("syntax is ok");
      expect(cell("lb", metric)).toContain("test is successful");
    }
    expect(cell("lb", "nginx_version")).toMatch(/nginx\/1\.\d+\.\d+/);
  });

  it("keeps both environments as upstream groups and picks one with the map", () => {
    expect(conf).toMatch(/upstream blue \{[^}]*server blue:8080;/s);
    expect(conf).toMatch(/upstream green \{[^}]*server green:8080;/s);
    expect(conf).toMatch(/map \$host \$live \{\s*default blue;\s*\}/);
    expect(conf).toContain("proxy_pass http://$live;");
  });
});
