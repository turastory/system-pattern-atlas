import { describe, expect, it } from "vitest";

import conf from "@/snippets/dns-resolution/unbound.conf?raw";

/*
 * Checks unbound.conf against unbound.conf(5) (read 2026-12-07,
 * https://unbound.docs.nlnetlabs.nl/en/latest/manpages/unbound.conf.html). The file was also
 * validated with unbound-checkconf 1.26.2 in Docker: research/verify/dns-resolution/snippet-check.txt.
 */
const SERVER_OPTIONS = new Set([
  "interface",
  "access-control",
  "cache-min-ttl",
  "cache-max-ttl",
  "cache-max-negative-ttl",
  "prefetch",
  "serve-expired",
  "serve-expired-ttl",
  "serve-expired-client-timeout",
  "qname-minimisation",
  "msg-cache-size",
  "rrset-cache-size",
]);
const FORWARD_OPTIONS = new Set(["name", "forward-addr"]);

function parse(text: string) {
  const sections: { name: string; options: [string, string][] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) continue;
    const [key = "", ...rest] = line.split(":");
    const value = rest.join(":").trim();
    if (!raw.startsWith(" ")) sections.push({ name: key, options: [] });
    else sections.at(-1)?.options.push([key, value]);
  }
  return sections;
}

describe("unbound.conf", () => {
  const sections = parse(conf);
  const server = new Map(sections.find((section) => section.name === "server")?.options);

  it("uses only documented clauses and options", () => {
    expect(sections.map((section) => section.name)).toEqual(["server", "forward-zone"]);
    for (const key of server.keys()) expect(SERVER_OPTIONS.has(key), key).toBe(true);
    for (const [key] of sections[1]?.options ?? [])
      expect(FORWARD_OPTIONS.has(key), key).toBe(true);
  });

  it("keeps answers for their own TTL and caps negative answers", () => {
    expect(server.get("cache-min-ttl")).toBe("0");
    expect(Number(server.get("cache-max-negative-ttl"))).toBeLessThan(3600);
  });

  it("limits how long expired answers are served", () => {
    expect(server.get("serve-expired")).toBe("yes");
    expect(Number(server.get("serve-expired-ttl"))).toBeGreaterThan(0);
  });
});
