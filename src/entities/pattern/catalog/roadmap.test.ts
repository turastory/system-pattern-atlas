import { describe, expect, it } from "vitest";

import { PATTERNS } from "@/entities/pattern/catalog";
import { CATEGORIES, GROUPS, KEYWORDS } from "@/entities/pattern/catalog/generated/taxonomy";
import {
  CATALOG_SECTIONS,
  resolveCatalogCategory,
  ROADMAP_TOPICS,
} from "@/entities/pattern/catalog/roadmap";
import { patternForRoadmapEntry } from "@/entities/pattern/catalog/roadmapLinks";

describe("roadmap catalog", () => {
  it("marks exactly the written entries as done and links them", () => {
    const done = ROADMAP_TOPICS.flatMap((topic) =>
      topic.entries.flatMap((entry) => {
        if (entry.priority !== "완료") return [];
        expect(patternForRoadmapEntry(topic, entry)?.category, entry.slug).toBe(topic.id);
        return entry.slug;
      }),
    );
    expect(done.toSorted()).toEqual(PATTERNS.map((pattern) => pattern.slug).toSorted());
  });

  it("has one topic per category and one row per collected keyword", () => {
    expect(ROADMAP_TOPICS.map(({ id }) => id)).toEqual(CATEGORIES.map(({ id }) => id));
    expect(ROADMAP_TOPICS.flatMap(({ entries }) => entries)).toHaveLength(KEYWORDS.length);
  });

  it("puts MVP candidates ahead of later keywords", () => {
    for (const keyword of KEYWORDS) {
      const entry = ROADMAP_TOPICS.flatMap(({ entries }) => entries).find(
        (row) => row.slug === keyword.slug,
      );
      if (entry?.priority === "완료") continue;
      expect(entry?.priority, keyword.slug).toBe(keyword.stage === "later" ? "P2" : "P1");
    }
  });

  it("uses the groups as catalog tabs and resolves groups and categories", () => {
    expect(CATALOG_SECTIONS.map(({ id }) => id)).toEqual(GROUPS.map(({ id }) => id));
    expect(resolveCatalogCategory("resilience")).toMatchObject({
      category: "resilience",
      activeTab: "resilience",
    });
    expect(resolveCatalogCategory("isolation")).toMatchObject({
      category: "isolation",
      activeTab: "resilience",
    });
    expect(resolveCatalogCategory("nope")).toMatchObject({ category: "all", activeTab: "all" });
  });
});
