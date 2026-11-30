import type { CatalogText, PatternText } from "@/entities/pattern/i18n/catalogText";
import type { PatternGuide } from "@/entities/pattern/model/pattern";

import keywords from "@/entities/pattern/i18n/en/keywords.json";
import relations from "@/entities/pattern/i18n/en/relations.json";
import topics from "@/entities/pattern/i18n/en/topics.json";

const guideFiles = import.meta.glob<PatternGuide>("./guides/*.json", { import: "default" });
const patternFiles = import.meta.glob<PatternText>("./patterns/*.json", {
  import: "default",
  eager: true,
});

/** Slug from a file path: `./guides/toast.json` becomes `toast`. */
function slugOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1, -".json".length);
}

/** Guide loaders keyed by slug. */
const guides = Object.fromEntries(
  Object.entries(guideFiles).map(([path, load]) => [slugOf(path), load]),
);

/** Card and search text keyed by slug: `./patterns/<slug>.json`. */
const patterns = Object.fromEntries(
  Object.entries(patternFiles).map(([path, text]) => [slugOf(path), text]),
);

/** English catalog text, loaded as its own chunk by `loadCatalogText("en")`. */
export const CATALOG_TEXT_EN: CatalogText = { patterns, topics, keywords, relations, guides };
