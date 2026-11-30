import { PATTERNS } from "@/entities/pattern/catalog";
import { CATEGORIES, GROUPS, KEYWORDS } from "@/entities/pattern/catalog/generated/taxonomy";
import type { KeywordDef } from "@/entities/pattern/catalog/generated/taxonomy";
import type { PatternGroupId } from "@/entities/pattern/model/category";

/** 완료: 내용을 채운 항목. P1: MVP 후보. P2: 그 뒤에 채울 항목. */
export type RoadmapPriority = "완료" | "P1" | "P2";
export type RoadmapKind = "개념" | "비교";

export interface RoadmapEntry {
  readonly slug: string;
  readonly nameKo: string;
  readonly name: string;
  readonly description: string;
  readonly priority: RoadmapPriority;
  readonly group: string;
}

/** A topic is a category: research/categories.tsv. */
export interface RoadmapTopic {
  readonly id: string;
  readonly nameKo: string;
  readonly kind: RoadmapKind;
  readonly group: PatternGroupId;
  readonly description: string;
  readonly entries: readonly RoadmapEntry[];
}

const implemented = new Set(PATTERNS.map((pattern) => pattern.slug));

function priorityOf(keyword: KeywordDef): RoadmapPriority {
  if (implemented.has(keyword.slug)) return "완료";
  return keyword.stage === "later" ? "P2" : "P1";
}

export const ROADMAP_TOPICS: readonly RoadmapTopic[] = CATEGORIES.map((category) => ({
  id: category.id,
  nameKo: category.labelKo,
  kind: "개념",
  group: category.group,
  description: category.description,
  entries: KEYWORDS.filter((keyword) => keyword.category === category.id).map((keyword) => ({
    slug: keyword.slug,
    nameKo: keyword.nameKo,
    name: keyword.name,
    description: keyword.summary,
    priority: priorityOf(keyword),
    group: "",
  })),
}));

export const ROADMAP_PATTERN_TOPICS = ROADMAP_TOPICS;

export function comparisonSlug(entry: Pick<RoadmapEntry, "name">): string {
  return entry.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Catalog tabs are the groups in research/groups.tsv order. */
export const CATALOG_SECTIONS = GROUPS.map((group) => ({
  id: group.id,
  label: group.labelKo,
  includes: (topic: RoadmapTopic) => topic.group === group.id,
}));

export function catalogSectionFor(topic: RoadmapTopic) {
  return CATALOG_SECTIONS.find((section) => section.includes(topic));
}

export const CATALOG_TABS = [{ id: "all", label: "전체" }, ...CATALOG_SECTIONS] as const;

export function resolveCatalogCategory(requested: string | null) {
  const topic = ROADMAP_TOPICS.find((candidate) => candidate.id === requested);
  const section = CATALOG_SECTIONS.find((candidate) => candidate.id === requested);
  const category = section?.id ?? topic?.id ?? "all";
  const activeTab = section?.id ?? (topic && catalogSectionFor(topic)?.id) ?? "all";
  return { category, section, activeTab };
}

export function catalogCategoryHref(category: string, search = "") {
  const params = new URLSearchParams(search);
  if (category === "all") params.delete("category");
  else params.set("category", category);
  return params.size ? `/?${params}` : "/";
}
