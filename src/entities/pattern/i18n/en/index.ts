import type { CatalogText } from "@/entities/pattern/i18n/catalogText";
import type { PatternGuide } from "@/entities/pattern/model/pattern";

import aliases from "@/entities/pattern/i18n/en/aliases.json";
import descriptions from "@/entities/pattern/i18n/en/patterns.json";
import keywords from "@/entities/pattern/i18n/en/keywords.json";
import topics from "@/entities/pattern/i18n/en/topics.json";

const guideFiles = import.meta.glob<PatternGuide>("./guides/*.json", { import: "default" });

/** Guide loaders keyed by slug: `./guides/toast.json` becomes `toast`. */
const guides = Object.fromEntries(
  Object.entries(guideFiles).map(([path, load]) => [
    path.slice("./guides/".length, -".json".length),
    load,
  ]),
);

const summaries: Record<string, { summary: string; description: string }> = descriptions;
const aliasLists: Record<string, readonly string[]> = aliases;

const patterns = Object.fromEntries(
  Object.entries(summaries).map(([slug, text]) => [
    slug,
    { ...text, aliases: aliasLists[slug] ?? [] },
  ]),
);

/** English catalog text, loaded as its own chunk by `loadCatalogText("en")`. */
export const CATALOG_TEXT_EN: CatalogText = { patterns, topics, keywords, guides };
