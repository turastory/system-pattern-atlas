import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import conf from "@/snippets/canary-release/nginx.conf?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/canary-release/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find(
    (cells) => cells[0] === "cr/nginx-check" && cells[5] === node && cells[6] === metric,
  )?.[7] ?? "";

describe("canary-release nginx.conf", () => {
  it("is the file nginx -t accepted, and its rollback copy too", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/canary-release/nginx.conf"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "nginx_conf_sha256"));
    for (const metric of ["nginx_t", "nginx_t_rollback"]) {
      expect(cell("lb", metric)).toContain("syntax is ok");
      expect(cell("lb", metric)).toContain("test is successful");
    }
    expect(cell("lb", "nginx_version")).toMatch(/nginx\/1\.\d+\.\d+/);
  });

  it("was rejected by nginx with 0% on the canary line", () => {
    expect(cell("lb", "nginx_t_zero")).toContain('invalid percent value "0%"');
  });

  it("splits by user id and routes to the chosen upstream group", () => {
    expect(conf).toMatch(
      /split_clients "\$\{http_x_user_id\}" \$variant \{\s*5% canary;\s*\* stable;\s*\}/,
    );
    expect(conf).toContain("proxy_pass http://$variant;");
  });
});
