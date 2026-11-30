import type { Locale } from "@/shared/i18n/locale";

import { PATTERNS } from "@/entities/pattern/catalog";
import type { RoadmapEntry, RoadmapTopic } from "@/entities/pattern/catalog/roadmap";
import {
  getCategory,
  PATTERN_GROUPS,
  type PatternCategoryId,
} from "@/entities/pattern/model/category";
import type { GuideLoader, Pattern, PatternExampleSummary } from "@/entities/pattern/model/pattern";

/** What cards and search show for a pattern, in one language. */
export interface PatternText {
  readonly summary: string;
  readonly description: string;
  readonly aliases: readonly string[];
  readonly example?: PatternExampleSummary;
}

export interface TopicText {
  readonly name: string;
  readonly description: string;
}

/**
 * Catalog text in a language other than Korean. Korean stays in the pattern entries; other
 * languages load as one chunk before their pages render, so Korean pages never download it.
 */
export interface CatalogText {
  readonly patterns: Readonly<Record<string, PatternText>>;
  readonly topics: Readonly<Record<string, TopicText>>;
  /** One-line definitions of every collected keyword, keyed by slug (roadmap and links). */
  readonly keywords: Readonly<Record<string, string>>;
  /** Why two keywords are related, keyed by `from|relation|to` from research/mapping.tsv. */
  readonly relations: Readonly<Record<string, string>>;
  /** Detail guidance loaders, keyed by pattern slug; each guide is its own chunk. */
  readonly guides: Readonly<Record<string, GuideLoader>>;
}

let english: CatalogText | undefined;

/**
 * Loads a pattern's English guidance, or undefined when it has none or the English catalog
 * text has not loaded. The list of guide files ships with the English text, not the main
 * bundle.
 */
export function englishGuideLoader(slug: string): GuideLoader | undefined {
  return english?.guides[slug];
}

/** Loads a language's catalog text. English pages await this before their first render. */
export async function loadCatalogText(locale: Locale): Promise<void> {
  if (locale !== "en" || english) return;
  english = (await import("@/entities/pattern/i18n/en")).CATALOG_TEXT_EN;
}

function catalogText(locale: Locale): CatalogText | undefined {
  return locale === "en" ? english : undefined;
}

const localizedCopies = new Map<Pattern, Pattern>();

/**
 * The pattern with its summary, description, aliases and detail guidance in the page
 * language. Every other field and loader is shared with the Korean entry. Falls back to
 * Korean when the text has not loaded.
 */
export function localizePattern(pattern: Pattern, locale: Locale): Pattern {
  const text = catalogText(locale)?.patterns[pattern.slug];
  if (!text) return pattern;
  let copy = localizedCopies.get(pattern);
  if (!copy) {
    copy = {
      ...pattern,
      summary: text.summary,
      description: text.description,
      aliases: text.aliases,
      example: text.example ?? pattern.example,
      loadGuide: englishGuideLoader(pattern.slug) ?? pattern.loadGuide,
    };
    localizedCopies.set(pattern, copy);
  }
  return copy;
}

const localizedLists = new Map<Locale, readonly Pattern[]>();

export function localizedPatterns(locale: Locale): readonly Pattern[] {
  if (!catalogText(locale)) return PATTERNS;
  let list = localizedLists.get(locale);
  if (!list) {
    list = PATTERNS.map((pattern) => localizePattern(pattern, locale));
    localizedLists.set(locale, list);
  }
  return list;
}

export function topicName(topic: Pick<RoadmapTopic, "id" | "nameKo">, locale: Locale): string {
  return catalogText(locale)?.topics[topic.id]?.name ?? topic.nameKo;
}

export function topicDescription(
  topic: Pick<RoadmapTopic, "id" | "description">,
  locale: Locale,
): string {
  return catalogText(locale)?.topics[topic.id]?.description ?? topic.description;
}

/** A pattern category's name, as its topic is called in the page language. */
export function categoryName(category: PatternCategoryId, locale: Locale): string {
  return catalogText(locale)?.topics[category]?.name ?? getCategory(category).labelKo;
}

/** A catalog group's name (a catalog tab) in the page language. */
export function groupName(id: string, locale: Locale): string {
  const group = PATTERN_GROUPS.find((candidate) => candidate.id === id);
  if (!group) return id;
  return locale === "en" ? group.label : group.labelKo;
}

/** Why two keywords are related, in the page language, falling back to Korean. */
export function relationReason(
  relation: { readonly from: string; readonly relation: string; readonly to: string },
  reasonKo: string,
  locale: Locale,
): string {
  const key = `${relation.from}|${relation.relation}|${relation.to}`;
  return catalogText(locale)?.relations[key] || reasonKo;
}

/** A keyword's one-line definition in the page language, falling back to Korean. */
export function keywordSummary(slug: string, summaryKo: string, locale: Locale): string {
  return catalogText(locale)?.keywords[slug] || summaryKo;
}

/**
 * How a roadmap entry reads in the page language: its title, the second name shown beside it
 * (Korean pages only), and a one-line description.
 */
export function roadmapEntryText(
  _topic: RoadmapTopic,
  entry: RoadmapEntry,
  locale: Locale,
): { title: string; secondaryName: string | null; description: string } {
  if (!catalogText(locale))
    return { title: entry.nameKo, secondaryName: entry.name, description: entry.description };
  return {
    title: entry.name,
    secondaryName: null,
    description: keywordSummary(entry.slug, entry.description, locale),
  };
}
