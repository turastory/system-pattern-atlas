import { getCategory, type PatternCategoryId } from "@/entities/pattern/model/category";
import type { Pattern } from "@/entities/pattern/model/pattern";

export type CategoryFilter = PatternCategoryId | "all";

export function matchesCategory(pattern: Pattern, category: CategoryFilter): boolean {
  if (category === "all") return true;
  return pattern.category === category;
}

export interface PatternQuery {
  readonly text: string;
  readonly category: CategoryFilter;
}

const SCORE = {
  exactName: 100,
  namePrefix: 80,
  exactAlias: 70,
  nameContains: 60,
  aliasContains: 50,
  summary: 25,
  description: 15,
  meta: 10,
} as const;

/**
 * Lowercases and strips whitespace, hyphens and underscores so that
 * "바텀 시트", "바텀시트" and "Bottom-Sheet" compare equal.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s\-_]+/g, "");
}

/** English aliases are searched on Korean pages too, so they ship with the search code. */
const englishTextFiles = import.meta.glob<{ readonly aliases: readonly string[] }>(
  "@/entities/pattern/i18n/en/patterns/*.json",
  { import: "default", eager: true },
);
const englishAliasesBySlug: Readonly<Record<string, readonly string[] | undefined>> =
  Object.fromEntries(
    Object.entries(englishTextFiles).map(([path, text]) => [
      path.slice(path.lastIndexOf("/") + 1, -".json".length),
      text.aliases,
    ]),
  );

interface NormalizedPatternFields {
  readonly names: readonly string[];
  readonly aliases: readonly string[];
  readonly exampleService: string;
  readonly exampleTitle: string;
  readonly summary: string;
  readonly description: string;
  readonly meta: readonly string[];
}

const normalizedFieldsCache = new WeakMap<Pattern, NormalizedPatternFields>();

function getNormalizedFields(pattern: Pattern): NormalizedPatternFields {
  const cached = normalizedFieldsCache.get(pattern);
  if (cached) return cached;

  const english = englishAliasesBySlug[pattern.slug];
  const rawAliases =
    english && english !== pattern.aliases ? [...pattern.aliases, ...english] : pattern.aliases;
  const category = getCategory(pattern.category);
  const fields: NormalizedPatternFields = {
    names: [pattern.name, pattern.nameKo].map(normalizeSearchText),
    aliases: rawAliases.map(normalizeSearchText),
    exampleService: pattern.example ? normalizeSearchText(pattern.example.service) : "",
    exampleTitle: pattern.example ? normalizeSearchText(pattern.example.title) : "",
    summary: normalizeSearchText(pattern.summary),
    description: normalizeSearchText(pattern.description),
    meta: [category.label, category.labelKo, ...pattern.tags].map(normalizeSearchText),
  };
  normalizedFieldsCache.set(pattern, fields);
  return fields;
}

function scoreToken(fields: NormalizedPatternFields, token: string): number {
  if (fields.names.includes(token)) return SCORE.exactName;
  if (fields.names.some((name) => name.startsWith(token))) return SCORE.namePrefix;

  if (fields.aliases.includes(token)) return SCORE.exactAlias;
  if (fields.names.some((name) => name.includes(token))) return SCORE.nameContains;
  if (fields.aliases.some((alias) => alias.includes(token))) return SCORE.aliasContains;
  if (fields.exampleService && fields.exampleService.includes(token)) return SCORE.aliasContains;

  if (fields.summary.includes(token)) return SCORE.summary;
  if (fields.exampleTitle && fields.exampleTitle.includes(token)) return SCORE.summary;
  if (fields.description.includes(token)) return SCORE.description;

  if (fields.meta.some((value) => value.includes(token))) return SCORE.meta;

  return 0;
}

/**
 * Filters patterns by category and free text.
 *
 * Every whitespace-separated token must match some field (AND search).
 * Results are ranked by how strongly they match; ties keep catalog order.
 */
export function searchPatterns(patterns: readonly Pattern[], query: PatternQuery): Pattern[] {
  const inCategory = patterns.filter((pattern) => matchesCategory(pattern, query.category));

  const tokens = query.text.split(/\s+/).map(normalizeSearchText).filter(Boolean);
  if (tokens.length === 0) return inCategory;

  // A query typed with spaces ("modal dialog") should also match as one phrase.
  const phrase = tokens.join("");

  return inCategory
    .map((pattern) => {
      const fields = getNormalizedFields(pattern);
      const tokenScores = tokens.map((token) => scoreToken(fields, token));
      const matchesAll = tokenScores.every((score) => score > 0);
      const phraseScore = tokens.length > 1 ? scoreToken(fields, phrase) : 0;
      const score = matchesAll ? tokenScores.reduce((sum, value) => sum + value, 0) : phraseScore;
      return { pattern, score: Math.max(score, phraseScore) };
    })
    .filter(({ score }) => score > 0)
    .toSorted((left, right) => right.score - left.score)
    .map(({ pattern }) => pattern);
}
