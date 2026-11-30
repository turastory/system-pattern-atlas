import { findPatternBySlug } from "@/entities/pattern/catalog";
import { patternPath } from "@/entities/pattern/model/pattern";
import {
  comparisonSlug,
  type RoadmapEntry,
  type RoadmapTopic,
} from "@/entities/pattern/catalog/roadmap";

export function patternForRoadmapEntry(_topic: RoadmapTopic, entry: RoadmapEntry) {
  return findPatternBySlug(entry.slug);
}

export function roadmapEntryAnchor(topic: RoadmapTopic, entry: RoadmapEntry) {
  return `${topic.id}-${comparisonSlug(entry)}`;
}

export function roadmapEntryHref(topic: RoadmapTopic, entry: RoadmapEntry) {
  const params = new URLSearchParams({ category: topic.id, q: entry.name });
  return `/roadmap?${params}#${roadmapEntryAnchor(topic, entry)}`;
}

/** Where an entry stands; pages turn it into words in their own language. */
export type RoadmapEntryStatus = "demo" | "planned";

export function roadmapEntryDestination(
  topic: RoadmapTopic,
  entry: RoadmapEntry,
): { href: string | undefined; status: RoadmapEntryStatus; hasDemo: boolean } {
  const pattern = patternForRoadmapEntry(topic, entry);
  if (pattern) return { href: patternPath(pattern), status: "demo", hasDemo: true };
  return { href: undefined, status: "planned", hasDemo: false };
}

export function findPatternByTerm(term: string) {
  return findPatternBySlug(term);
}
