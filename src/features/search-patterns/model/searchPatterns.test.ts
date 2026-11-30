import { describe, expect, it } from "vitest";

import { PATTERNS } from "@/entities/pattern/catalog";
import { loadCatalogText, localizedPatterns } from "@/entities/pattern/i18n/catalogText";

import {
  normalizeSearchText,
  searchPatterns,
} from "@/features/search-patterns/model/searchPatterns";

function slugsFor(
  text: string,
  category: Parameters<typeof searchPatterns>[1]["category"] = "all",
) {
  return searchPatterns(PATTERNS, { text, category }).map((pattern) => pattern.slug);
}

describe("normalizeSearchText", () => {
  it("ignores case, whitespace, hyphens and underscores", () => {
    expect(normalizeSearchText(" Circuit-Breaker ")).toBe("circuitbreaker");
    expect(normalizeSearchText("서킷 브레이커")).toBe(normalizeSearchText("서킷브레이커"));
    expect(normalizeSearchText("retry_storm")).toBe("retrystorm");
  });
});

describe("searchPatterns", () => {
  it("returns every pattern in catalog order for an empty query", () => {
    expect(slugsFor("   ")).toEqual(PATTERNS.map((pattern) => pattern.slug));
  });

  it("matches English and Korean names, typed with or without spaces", () => {
    expect(slugsFor("circuit breaker")[0]).toBe("circuit-breaker");
    expect(slugsFor("서킷브레이커")[0]).toBe("circuit-breaker");
  });

  it("matches aliases people actually type, including English aliases on Korean pages", () => {
    expect(slugsFor("회로 차단기")).toContain("circuit-breaker");
    expect(slugsFor("Hystrix")).toContain("circuit-breaker");
    expect(slugsFor("trip the circuit")).toContain("circuit-breaker");
  });

  it("finds the same entry on Korean and English pages", async () => {
    await loadCatalogText("en");
    for (const locale of ["ko", "en"] as const) {
      expect(
        searchPatterns(localizedPatterns(locale), { text: "breaker", category: "all" })[0]?.slug,
      ).toBe("circuit-breaker");
    }
  });

  it("requires every token to match when the phrase does not", () => {
    expect(slugsFor("breaker zzzz")).toEqual([]);
  });

  it("filters by category before matching text", () => {
    expect(slugsFor("", "isolation")).toEqual(
      PATTERNS.filter((pattern) => pattern.category === "isolation").map((pattern) => pattern.slug),
    );
    expect(slugsFor("브레이커", "retry")).not.toContain("circuit-breaker");
  });

  it("returns nothing when no field matches", () => {
    expect(slugsFor("존재하지않는패턴")).toEqual([]);
  });
});
