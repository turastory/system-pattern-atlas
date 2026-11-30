import { CATEGORIES, GROUPS } from "@/entities/pattern/catalog/generated/taxonomy";

/** 카테고리는 research/categories.tsv에서 생성한다(catalog/generated/taxonomy.ts). */
export const PATTERN_CATEGORIES = CATEGORIES;

export const PATTERN_GROUPS = GROUPS;
export type PatternGroupId = (typeof GROUPS)[number]["id"];

export type PatternCategory = (typeof PATTERN_CATEGORIES)[number];
export type PatternCategoryId = PatternCategory["id"];

export function isPatternCategoryId(value: unknown): value is PatternCategoryId {
  return PATTERN_CATEGORIES.some((category) => category.id === value);
}

export function getCategory(id: PatternCategoryId): PatternCategory {
  const category = PATTERN_CATEGORIES.find((candidate) => candidate.id === id);
  if (!category) throw new Error(`Unknown pattern category: ${id}`);
  return category;
}
