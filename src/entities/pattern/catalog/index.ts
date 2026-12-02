import { PATTERN_CATEGORIES } from "@/entities/pattern/model/category";
import type { Pattern } from "@/entities/pattern/model/pattern";

/**
 * Entries with written content, one `catalog/<slug>/pattern.tsx` each. The entry files hold
 * only card and search data plus loaders, so collecting them eagerly keeps stories, guides and
 * thumbnails out of the initial bundle. Every other keyword shows on the roadmap.
 */
const entryModules = import.meta.glob<Record<string, Pattern>>("./*/pattern.tsx", { eager: true });

const UNORDERED_PATTERNS: readonly Pattern[] = Object.values(entryModules).flatMap((module) =>
  Object.values(module),
);

const categoryOrder = new Map<string, number>(
  PATTERN_CATEGORIES.map((category, index) => [category.id, index]),
);

/** Every catalog pattern, ordered by category and then by slug. */
export const PATTERNS: readonly Pattern[] = UNORDERED_PATTERNS.toSorted(
  (left, right) =>
    (categoryOrder.get(left.category) ?? 0) - (categoryOrder.get(right.category) ?? 0) ||
    left.slug.localeCompare(right.slug),
);

export function findPatternBySlug(slug: string): Pattern | undefined {
  return PATTERNS.find((pattern) => pattern.slug === slug);
}
