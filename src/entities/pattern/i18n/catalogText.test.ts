import { beforeAll, describe, expect, it } from "vitest";

import { PATTERNS } from "@/entities/pattern/catalog";
import { RELATIONS } from "@/entities/pattern/catalog/generated/relations";
import { KEYWORDS } from "@/entities/pattern/catalog/generated/taxonomy";
import { ROADMAP_TOPICS } from "@/entities/pattern/catalog/roadmap";
import {
  categoryName,
  englishGuideLoader,
  groupName,
  keywordSummary,
  loadCatalogText,
  localizePattern,
  localizedPatterns,
  roadmapEntryText,
  topicName,
} from "@/entities/pattern/i18n/catalogText";
import { CATALOG_TEXT_EN } from "@/entities/pattern/i18n/en";
import { findKeyword } from "@/entities/pattern/model/relations";

const HANGUL = /[가-힣]/;

/** Entries written in phase 1 (pattern.draft.tsx) already carry English text but aren't listed yet. */
const DRAFT_SLUGS = Object.keys(import.meta.glob("../catalog/*/pattern.draft.tsx")).map(
  (path) => path.split("/").at(-2) ?? "",
);

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

describe("English catalog text", () => {
  it("covers every written entry, topic and keyword, and nothing else", () => {
    expect(Object.keys(CATALOG_TEXT_EN.patterns).toSorted()).toEqual(
      [...PATTERNS.map((pattern) => pattern.slug), ...DRAFT_SLUGS].toSorted(),
    );
    expect(Object.keys(CATALOG_TEXT_EN.topics).toSorted()).toEqual(
      ROADMAP_TOPICS.map((topic) => topic.id).toSorted(),
    );
    expect(Object.keys(CATALOG_TEXT_EN.keywords).toSorted()).toEqual(
      KEYWORDS.map((keyword) => keyword.slug).toSorted(),
    );
    expect(Object.keys(CATALOG_TEXT_EN.relations).toSorted()).toEqual(
      RELATIONS.map(
        (relation) => `${relation.from}|${relation.relation}|${relation.to}`,
      ).toSorted(),
    );
  });

  it("has no Korean and no empty text", () => {
    const values = [
      ...Object.values(CATALOG_TEXT_EN.patterns).flatMap(strings),
      ...Object.values(CATALOG_TEXT_EN.topics).flatMap(strings),
      ...Object.values(CATALOG_TEXT_EN.keywords),
      ...Object.values(CATALOG_TEXT_EN.relations),
    ];
    expect(values.filter((value) => HANGUL.test(value))).toEqual([]);
    expect(values.filter((value) => value.trim() === "")).toEqual([]);
    for (const [slug, text] of Object.entries(CATALOG_TEXT_EN.patterns)) {
      expect(text.aliases.length, slug).toBeGreaterThan(0);
    }
  });
});

describe("English guidance", () => {
  beforeAll(() => loadCatalogText("en"));

  it.each(PATTERNS.map((pattern) => [pattern.slug, pattern] as const))(
    "%s mirrors its Korean guidance item for item",
    async (slug, pattern) => {
      const load = englishGuideLoader(slug);
      expect(load, `${slug} has no English guide`).toBeDefined();
      if (!load) return;
      const [korean, english] = await Promise.all([pattern.loadGuide(), load()]);
      expect(strings(english).filter((text) => HANGUL.test(text))).toEqual([]);
      expect(strings(english).filter((text) => text.trim() === "")).toEqual([]);
      expect(Boolean(english.origin)).toBe(Boolean(korean.origin));
      expect(english.whenToUse).toHaveLength(korean.whenToUse.length);
      expect(english.whenNotToUse).toHaveLength(korean.whenNotToUse.length);
      expect(english.tradeoffs).toHaveLength(korean.tradeoffs.length);
      expect(english.tradeoffGroups?.map((group) => group.size)).toEqual(
        korean.tradeoffGroups?.map((group) => group.size),
      );
      // Cases cite the same sources in the same order.
      expect(english.cases.map((item) => item.sourceUrl)).toEqual(
        korean.cases.map((item) => item.sourceUrl),
      );
      // Alternatives point to the same keywords and read like the English page title.
      expect(english.alternatives.map((alternative) => alternative.slug)).toEqual(
        korean.alternatives.map((alternative) => alternative.slug),
      );
      for (const alternative of english.alternatives) {
        if (!alternative.slug) continue;
        expect(alternative.name, `${slug} -> ${alternative.slug}`).toBe(
          findKeyword(alternative.slug)?.name,
        );
      }
    },
  );
});

describe("localized catalog", () => {
  beforeAll(() => loadCatalogText("en"));

  it("keeps Korean pages on the Korean entries", () => {
    expect(localizedPatterns("ko")).toBe(PATTERNS);
    const [first] = PATTERNS;
    if (!first) throw new Error("The catalog is empty");
    expect(localizePattern(first, "ko")).toBe(first);
  });

  it("swaps in English text and keeps everything else", () => {
    const [first] = PATTERNS;
    if (!first) throw new Error("The catalog is empty");
    const english = localizePattern(first, "en");
    expect(english.summary).toBe(CATALOG_TEXT_EN.patterns[first.slug]?.summary);
    expect(english.loadThumbnail).toBe(first.loadThumbnail);
    expect(english.loadGuide).toBe(englishGuideLoader(first.slug));
    expect(english.loadPreview).toBe(first.loadPreview);
    expect(localizePattern(first, "en")).toBe(english);
    expect(localizedPatterns("en")).toHaveLength(PATTERNS.length);
  });

  it("names groups, topics, categories and keywords in the page language", () => {
    const retry = ROADMAP_TOPICS.find((topic) => topic.id === "retry");
    if (!retry) throw new Error("Missing topic: retry");
    expect(topicName(retry, "en")).toBe("Retry");
    expect(topicName(retry, "ko")).toBe("재시도");
    expect(categoryName("retry", "en")).toBe("Retry");
    expect(groupName("resilience", "en")).toBe("Resilience");
    expect(groupName("resilience", "ko")).toBe("회복력");
    const [entry] = retry.entries;
    if (!entry) throw new Error("No retry entries");
    expect(roadmapEntryText(retry, entry, "ko")).toEqual({
      title: entry.nameKo,
      secondaryName: entry.name,
      description: entry.description,
    });
    expect(roadmapEntryText(retry, entry, "en")).toEqual({
      title: entry.name,
      secondaryName: null,
      description: CATALOG_TEXT_EN.keywords[entry.slug],
    });
    expect(keywordSummary(entry.slug, "원문", "ko")).toBe("원문");
  });
});
