import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import conf from "@/snippets/reverse-proxy/nginx.conf?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/reverse-proxy/results.tsv"),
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

/** The text of the location block for `path`. */
function location(path: string): string {
  const start = code.indexOf(`location ${path} {`);
  return code.slice(start, code.indexOf("}", start));
}

describe("reverse-proxy nginx.conf", () => {
  it("is the file nginx ran in the recorded runs, and nginx -t accepted it", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/reverse-proxy/nginx.conf"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "snippet_sha256"));
    expect(cell("nginx", "config_test")).toContain("test is successful");
  });

  it("ends TLS and routes shop.example/api/ to app-a, the rest to app-b", () => {
    expect(code.match(/listen 8443 ssl;/g)).toHaveLength(2);
    expect(location("/api/")).toContain("proxy_pass http://app_a;");
    expect(code).toMatch(/server_name img\.example;[\s\S]*?proxy_pass http:\/\/app_b;/);
  });

  it("appends the client address and names the scheme for the backend", () => {
    expect(code).toContain("proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;");
    expect(code).toContain("proxy_set_header X-Forwarded-Proto $scheme;");
    expect(code).toContain(
      'proxy_set_header Forwarded "for=$remote_addr;proto=$scheme;host=$host";',
    );
  });

  it("turns buffering off only on /big-unbuffered and times out /slow after 1s", () => {
    expect(code.match(/proxy_buffering off;/g)).toHaveLength(1);
    expect(location("/big-unbuffered")).toContain("proxy_buffering off;");
    expect(location("/slow")).toContain("proxy_read_timeout 1s;");
  });

  it("passes a failed POST to the next server only with non_idempotent", () => {
    expect(location("/retry/unsafe")).toContain(
      "proxy_next_upstream error timeout non_idempotent;",
    );
    expect(location("/retry/post")).not.toContain("proxy_next_upstream");
  });
});
