import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Site chrome must use the design tokens from global.css (documented in DESIGN.md).
 * Excluded on purpose:
 * - shared/ui/patterns and shared/ui/Tabs: copy-paste components use the default Tailwind palette.
 * - entities/pattern/catalog and shared/sim: simulations and thumbnails draw on the light demo
 *   stage, not site chrome.
 * - ThumbStage: its px sizes are a contract with thumbnail-motion.css.
 */
const sources = import.meta.glob<string>("/src/**/*.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
});

const EXCLUDED = [
  /^\/src\/shared\/ui\/patterns\//,
  /^\/src\/entities\/pattern\/catalog\//,
  /^\/src\/shared\/sim\//,
  /^\/src\/shared\/ui\/Tabs\.tsx$/,
  /\/ThumbStage\.tsx$/,
  /\.test\.tsx$/,
];

const RULES = [
  { name: "raw hex colour", pattern: /\[#[0-9a-fA-F]{3,8}\]/ },
  {
    name: "default palette colour",
    pattern:
      /\b(?:text|bg|border|ring|decoration|divide|outline|placeholder:text)-(?:slate|gray|zinc|neutral|white|black|red|rose|emerald|green|amber|yellow|blue|indigo)\b/,
  },
  { name: "arbitrary font size", pattern: /\btext-\[\d/ },
  { name: "arbitrary radius", pattern: /\brounded-\[/ },
  { name: "default type scale step", pattern: /\btext-(?:xs|sm|base|lg|xl|[2-9]xl)\b/ },
];

const chromeFiles = Object.entries(sources).filter(
  ([path]) => !EXCLUDED.some((pattern) => pattern.test(path)),
);

/**
 * Strong colour belongs to state on the simulation stage (DESIGN.md -> Stage colours). Chrome
 * stays nearly colourless, so only the files that frame the stage may use state and role colours.
 */
const STAGE_FRAME = [/\/DemoPanel\.tsx$/, /\/PatternPreview\.tsx$/];
const STAGE_COLOUR =
  /\b(?:text|bg|border|ring|outline|fill|stroke|decoration|from|via|to)-(?:state|role)-[a-z-]+/;

// Read from disk: the test config turns CSS imports off.
const globalCss = readFileSync(resolve(process.cwd(), "src/app/styles/global.css"), "utf8");
const designDoc = readFileSync(resolve(process.cwd(), "DESIGN.md"), "utf8");
const themeBlock = globalCss.slice(
  globalCss.indexOf("@theme"),
  globalCss.indexOf("@custom-variant"),
);
/** Colour, type, radius and width tokens declared in `@theme`, as used in class names. */
const declaredTokens = [
  ...themeBlock.matchAll(/--(color|text|radius|container)-([a-z0-9-]+?)(?:--line-height)?:/g),
].map(([, kind, name]) =>
  kind === "color"
    ? name
    : `${kind === "text" ? "text" : kind === "radius" ? "rounded" : "max-w"}-${name}`,
);

describe("design tokens", () => {
  it("checks a meaningful set of chrome files", () => {
    expect(chromeFiles.length).toBeGreaterThan(10);
  });

  it.each(chromeFiles)("%s uses design tokens only", (path, source) => {
    for (const rule of RULES) {
      expect(source.match(rule.pattern)?.[0], rule.name).toBeUndefined();
    }
    if (!STAGE_FRAME.some((pattern) => pattern.test(path))) {
      expect(source.match(STAGE_COLOUR)?.[0], "state or role colour in chrome").toBeUndefined();
    }
  });

  it("documents every colour, type, radius and width token in DESIGN.md", () => {
    expect(declaredTokens.length).toBeGreaterThan(40);
    const missing = [...new Set(declaredTokens)].filter(
      (token) => !designDoc.includes(`\`${token}\``),
    );
    expect(missing).toEqual([]);
  });
});
