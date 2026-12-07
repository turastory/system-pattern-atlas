// ESLint flat config (eslint.config.ts) for three layers under src/: presentation, business and
// data. A layer may import the layers under it and never the ones above. `closedLayers` also
// keeps presentation from skipping the business layer to reach data access; `openLayers` allows
// that skip. Uses the core rule no-restricted-imports with `regex` patterns.
import type { Linter } from "eslint";

const deny = (files: string, layers: string[], message: string): Linter.Config => ({
  files: [files],
  rules: {
    "no-restricted-imports": [
      "error",
      { patterns: [{ regex: `(^|/)(${layers.join("|")})/`, message }] },
    ],
  },
});

const upward: Linter.Config[] = [
  deny(
    "src/data/**/*.ts",
    ["business", "presentation"],
    "Data access sits at the bottom; return its own types and let the layer above map them.",
  ),
  deny(
    "src/business/**/*.ts",
    ["presentation"],
    "The business layer does not know about HTTP or response shapes.",
  ),
];

export const openLayers: Linter.Config[] = upward;

export const closedLayers: Linter.Config[] = [
  ...upward,
  deny(
    "src/presentation/**/*.ts",
    ["data"],
    "Closed layers: presentation calls the business layer, which calls data access.",
  ),
];

export default closedLayers;
