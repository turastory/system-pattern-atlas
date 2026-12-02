import type { ComponentType } from "react";

import type { KeywordKind } from "@/entities/pattern/catalog/generated/taxonomy";
import type { PatternCategoryId } from "@/entities/pattern/model/category";
import type { Locale } from "@/shared/i18n/locale";

export interface PatternAlternative {
  readonly name: string;
  /** Slug of a catalog pattern. Omit when the alternative is not in the catalog yet. */
  readonly slug?: string;
  readonly reason: string;
}

/**
 * Loads a source file as text, e.g. `() => import("@/shared/ui/patterns/tabs/Tabs.tsx?raw")`.
 * Source text is only needed on the detail page, so it stays out of the main bundle.
 */
export type SourceLoader = () => Promise<{ readonly default: string }>;

/**
 * Loads an interactive demo component on demand so the catalog page does not download every demo.
 */
export type PreviewLoader = () => Promise<ComponentType>;

/**
 * Loads a catalog thumbnail when its card nears the viewport, so the initial catalog bundle
 * does not carry every miniature.
 */
export type ThumbnailLoader = () => Promise<ComponentType>;

/** Snippet tabs on the detail page, in this order (D-004). */
export const SNIPPET_LANGUAGES = ["typescript", "go", "config"] as const;
export type SnippetLanguage = (typeof SNIPPET_LANGUAGES)[number];

export interface PatternSource {
  readonly fileName: string;
  /** What this file is for, e.g. "TypeScript", "Go" or "Resilience4j config". */
  readonly role: string;
  readonly language: SnippetLanguage;
  readonly load: SourceLoader;
}

/** A public, sourced use of the pattern (D-008). */
export interface PatternCase {
  /** Who and where, e.g. "Netflix Hystrix". */
  readonly title: string;
  /** The generalized scenario in one line. */
  readonly scenario: string;
  readonly sourceLabel: string;
  readonly sourceUrl: string;
}

/** Real-world service example shown on the catalog card and detail page. */
export interface PatternExampleSummary {
  /** Service name shown before the separator, e.g. "틴더" or "Tinder". */
  readonly service: string;
  /** Short scene title shown on the card, e.g. "프로필 한 장에서 결정하기". */
  readonly title: string;
}

/**
 * Guidance shown only on an entry's detail page. It lives in `<slug>/guide.ts` and is loaded
 * with the page, so the catalog bundle carries only what cards and search need.
 */
export interface PatternGuide {
  /**
   * Where the name comes from, when the story helps people remember the pattern.
   * Leave it out when the name explains itself.
   */
  readonly origin?: string;
  readonly whenToUse: readonly string[];
  readonly whenNotToUse: readonly string[];
  readonly alternatives: readonly PatternAlternative[];
  /** Trade-offs and common mistakes (the original's accessibility slot, D-005). */
  readonly tradeoffs: readonly string[];
  /**
   * Optional headings over consecutive runs of `tradeoffs`, e.g. "CDC로 읽을 때" over the next
   * four items. The sizes add up to the number of trade-offs.
   */
  readonly tradeoffGroups?: readonly { readonly title: string; readonly size: number }[];
  readonly cases: readonly PatternCase[];
}

export type GuideLoader = () => Promise<PatternGuide>;

/** A catalog entry: what cards and search need, plus loaders for the detail page. */
interface PatternEntry {
  readonly slug: string;
  readonly name: string;
  readonly nameKo: string;
  /** Other names people search for, in Korean or English. */
  readonly aliases: readonly string[];
  readonly category: PatternCategoryId;
  /** Optional real-world service example surfaced right on the catalog card. */
  readonly example?: PatternExampleSummary;
  /** One line shown on catalog cards. */
  readonly summary: string;
  readonly description: string;
  readonly tags: readonly string[];
  /** Loads the detail-page guidance (when to use, alternatives, trade-offs, cases). */
  readonly loadGuide: GuideLoader;
  /** Loads the controllable simulation rendered on the detail page. */
  readonly loadPreview: PreviewLoader;
  /**
   * Loads the entry told as a sequence of short animated chapters. When present, the detail
   * page shows it at the head of the article instead of the full-width simulation stage.
   */
  readonly loadStory?: PreviewLoader;
  /** Loads the looping miniature rendered on catalog cards. It must be decorative. */
  readonly loadThumbnail: ThumbnailLoader;
}

export type Pattern = PatternEntry & {
  readonly kind: KeywordKind;
  /** Snippets in SNIPPET_LANGUAGES order. Concept entries may have none. */
  readonly sources: readonly PatternSource[];
};

/**
 * Headword of an entry in a page language. Korean pages lead with the Korean name and show the
 * English term beside it; English pages show the English name once.
 */
export function patternHeadword(pattern: Pick<Pattern, "name" | "nameKo">, locale: Locale) {
  return locale === "en" ? pattern.name : pattern.nameKo;
}

/** The second name shown beside the headword, or null when the headword already is it. */
export function patternSecondaryName(pattern: Pick<Pattern, "name">, locale: Locale) {
  return locale === "en" ? null : pattern.name;
}

/**
 * Detail page address. Patterns and practices live under /patterns; concepts, failures, laws and
 * antipatterns under /concepts. The address follows what an entry is, so regrouping the catalog
 * never changes a link.
 */
export function patternPath(pattern: Pick<Pattern, "slug" | "kind">): string {
  const isPattern = pattern.kind === "pattern" || pattern.kind === "practice";
  return `${isPattern ? "/patterns" : "/concepts"}/${pattern.slug}`;
}
