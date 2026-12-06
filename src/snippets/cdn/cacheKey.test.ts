import { describe, expect, it } from "vitest";

import { edgeTtlSeconds, normalizedCacheKey } from "@/snippets/cdn/cacheKey";

describe("edgeTtlSeconds", () => {
  it("reads the Cache-Control values the recorded origin sent", () => {
    expect(edgeTtlSeconds("public, max-age=0, s-maxage=60")).toBe(60);
    expect(edgeTtlSeconds("max-age=60")).toBe(60);
    expect(edgeTtlSeconds("private, max-age=60")).toBe(0);
    expect(edgeTtlSeconds("no-store")).toBe(0);
  });

  it("does not store without a lifetime or with no-cache", () => {
    expect(edgeTtlSeconds(null)).toBe(0);
    expect(edgeTtlSeconds("public")).toBe(0);
    expect(edgeTtlSeconds("no-cache, max-age=60")).toBe(0);
    expect(edgeTtlSeconds("Max-Age=30")).toBe(30);
  });
});

describe("normalizedCacheKey", () => {
  it("gathers the key-raw run's 30 URLs into its 3 objects", () => {
    const urls = Array.from({ length: 30 }, (_, i) => `/item/p${i % 3}?utm_source=u${i}`);
    const keys = new Set(urls.map((url) => normalizedCacheKey(url, [])));
    expect([...keys].sort()).toEqual(["/item/p0", "/item/p1", "/item/p2"]);
  });

  it("keeps listed parameters in one order", () => {
    expect(normalizedCacheKey("/img?w=2&utm_source=x&h=1", ["w", "h"])).toBe("/img?h=1&w=2");
    expect(normalizedCacheKey("/img?h=1&w=2", ["w", "h"])).toBe(
      normalizedCacheKey("/img?w=2&h=1", ["h", "w"]),
    );
  });
});
