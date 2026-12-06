import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import properties from "@/snippets/read-through/application.properties?raw";

/**
 * Keys CaffeineSpec parses, from its Javadoc (Caffeine 3.3.1):
 * https://github.com/ben-manes/caffeine/blob/master/caffeine/src/main/java/com/github/benmanes/caffeine/cache/CaffeineSpec.java
 */
const SPEC_KEYS = new Set([
  "initialCapacity",
  "maximumSize",
  "maximumWeight",
  "expireAfterAccess",
  "expireAfterWrite",
  "refreshAfterWrite",
  "weakKeys",
  "weakValues",
  "softValues",
  "recordStats",
]);
/** Spring Boot cache properties this file uses (docs.spring.io/spring-boot/reference/io/caching.html). */
const SPRING_KEYS = new Set([
  "spring.cache.type",
  "spring.cache.cache-names",
  "spring.cache.caffeine.spec",
]);

const entries = new Map(
  properties
    .split("\n")
    .filter((line) => line.trim() && !line.startsWith("#"))
    .map((line) => {
      const at = line.indexOf("=");
      return [line.slice(0, at), line.slice(at + 1)] as const;
    }),
);
const spec = new Map(
  (entries.get("spring.cache.caffeine.spec") ?? "").split(",").map((part) => {
    const [key = "", value = ""] = part.split("=");
    return [key.trim(), value.trim()] as const;
  }),
);
const seconds = (value: string) => {
  const match = /^(\d+)([dhms])$/.exec(value);
  if (!match) throw new Error(`not a short duration: ${value}`);
  return Number(match[1]) * { d: 86400, h: 3600, m: 60, s: 1 }[match[2] as "d" | "h" | "m" | "s"];
};

describe("read-through application.properties", () => {
  it("uses only documented Spring Boot and CaffeineSpec keys", () => {
    for (const key of entries.keys()) expect(SPRING_KEYS.has(key), key).toBe(true);
    for (const key of spec.keys()) expect(SPEC_KEYS.has(key), key).toBe(true);
    expect(entries.get("spring.cache.type")).toBe("caffeine");
  });

  it("refreshes before it expires", () => {
    expect(seconds(spec.get("refreshAfterWrite")!)).toBeLessThan(
      seconds(spec.get("expireAfterWrite")!),
    );
  });

  it("is the spec the real Caffeine parsed in the recorded check", () => {
    const check = new Map(
      readFileSync(resolve(process.cwd(), "evidence/verify/read-through/spec-check.txt"), "utf8")
        .trim()
        .split("\n")
        .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
    );
    expect(check.get("spec")).toBe(entries.get("spring.cache.caffeine.spec"));
    expect(check.get("parsed")).toBe(check.get("spec"));
    expect(check.get("loading_cache_loads")).toBe("1");
    expect(check.get("plain_cache")).toBe("refreshAfterWrite requires a LoadingCache");
  });
});
