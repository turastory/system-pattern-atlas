import { render } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it } from "vitest";

import { findPatternBySlug, PATTERNS } from "@/entities/pattern/catalog";
import { KEYWORDS } from "@/entities/pattern/catalog/generated/taxonomy";
import { RELATIONS } from "@/entities/pattern/catalog/generated/relations";
import { isPatternCategoryId, PATTERN_CATEGORIES } from "@/entities/pattern/model/category";
import { SNIPPET_LANGUAGES } from "@/entities/pattern/model/pattern";
import { findKeyword } from "@/entities/pattern/model/relations";

const SYMMETRIC = new Set(["alternative", "compare", "complement"]);

describe("pattern catalog", () => {
  it("has unique, URL-safe slugs", () => {
    const slugs = PATTERNS.map((pattern) => pattern.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it.each(PATTERNS.map((pattern) => [pattern.slug, pattern] as const))(
    "%s matches its row in research/keywords.tsv",
    (slug, pattern) => {
      const keyword = findKeyword(slug);
      expect(keyword, "collected keyword").toBeDefined();
      expect(pattern.category).toBe(keyword?.category);
      expect(pattern.kind).toBe(keyword?.kind);
      expect(pattern.name).toBe(keyword?.name);
      expect(pattern.nameKo).toBe(keyword?.nameKo);
      expect(isPatternCategoryId(pattern.category)).toBe(true);
    },
  );

  it.each(PATTERNS.map((pattern) => [pattern.slug, pattern] as const))(
    "%s has complete guidance, sourced cases and examples in every language",
    async (_slug, pattern) => {
      expect(pattern.description.length).toBeGreaterThan(0);
      const guide = await pattern.loadGuide();
      expect(guide.whenToUse.length).toBeGreaterThan(0);
      expect(guide.whenNotToUse.length).toBeGreaterThan(0);
      expect(guide.alternatives.length).toBeGreaterThan(0);
      expect(guide.tradeoffs.length).toBeGreaterThan(0);
      if (guide.tradeoffGroups)
        expect(guide.tradeoffGroups.reduce((sum, group) => sum + group.size, 0)).toBe(
          guide.tradeoffs.length,
        );
      expect(guide.cases.length).toBeGreaterThan(0);
      for (const item of guide.cases) expect(item.sourceUrl).toMatch(/^https:\/\//);
      // D-004: TypeScript, Go and a config file, in that order.
      expect(pattern.sources.map((source) => source.language)).toEqual([...SNIPPET_LANGUAGES]);
      for (const source of pattern.sources) {
        expect((await source.load()).default.trim().length).toBeGreaterThan(0);
      }
    },
  );

  it("links alternatives to collected keywords under their Korean names", async () => {
    for (const pattern of PATTERNS) {
      const { alternatives } = await pattern.loadGuide();
      for (const alternative of alternatives) {
        if (!alternative.slug) continue;
        const keyword = findKeyword(alternative.slug);
        expect(keyword, `${pattern.slug} -> ${alternative.slug}`).toBeDefined();
        expect(alternative.slug).not.toBe(pattern.slug);
        // The link text should read like the title the reader lands on.
        expect(alternative.name, `${pattern.slug} -> ${alternative.slug}`).toBe(keyword?.nameKo);
      }
    }
  });

  it("keeps patterns grouped in category order", () => {
    const order = PATTERN_CATEGORIES.map((category) => category.id);
    const positions = PATTERNS.map((pattern) => order.indexOf(pattern.category));
    expect(positions).toEqual(positions.toSorted((left, right) => left - right));
  });

  it("returns undefined for unknown slugs", () => {
    expect(findPatternBySlug("unknown")).toBeUndefined();
  });

  it.each(PATTERNS.map((pattern) => [pattern.slug, pattern] as const))(
    "%s thumbnail renders a frame",
    async (_slug, pattern) => {
      const { container } = render(createElement(await pattern.loadThumbnail()));
      expect(container.querySelector("svg, div")).not.toBeNull();
    },
  );
});

describe("relations from research/mapping.tsv", () => {
  const slugs = new Set(KEYWORDS.map((keyword) => keyword.slug));

  it("only connect collected keywords, never a keyword to itself", () => {
    for (const relation of RELATIONS) {
      expect(slugs.has(relation.from), relation.from).toBe(true);
      expect(slugs.has(relation.to), relation.to).toBe(true);
      expect(relation.from).not.toBe(relation.to);
    }
  });

  it("hold one relation per pair, with symmetric pairs written once", () => {
    const pairs = RELATIONS.map((relation) => [relation.from, relation.to].toSorted().join("|"));
    expect(new Set(pairs).size).toBe(pairs.length);
    for (const relation of RELATIONS.filter((item) => SYMMETRIC.has(item.relation))) {
      expect(relation.from < relation.to, `${relation.from} ${relation.to}`).toBe(true);
    }
  });

  it("point prevents at failures, antipatterns or anomalies", () => {
    const anomalies = new Set(["isolation-anomaly"]);
    for (const relation of RELATIONS.filter((item) => item.relation === "prevents")) {
      const target = findKeyword(relation.to);
      const ok =
        target?.kind === "failure" ||
        target?.kind === "antipattern" ||
        anomalies.has(target?.category ?? "");
      expect(ok, `${relation.from} prevents ${relation.to}`).toBe(true);
    }
  });

  it("give every collected keyword at least one link", () => {
    const linked = new Set(RELATIONS.flatMap((relation) => [relation.from, relation.to]));
    expect(KEYWORDS.filter((keyword) => !linked.has(keyword.slug)).map((k) => k.slug)).toEqual([]);
  });
});
