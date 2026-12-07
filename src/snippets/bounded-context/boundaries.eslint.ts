// ESLint flat config (eslint.config.ts) that keeps two bounded contexts apart. Billing and
// shipping may not import each other's files, and from the customers context they may import only
// its published events.
import type { Linter } from "eslint";

const onlyPublishedEvents = {
  regex: "(^|/)customers/(?!events$)",
  message: "Read the customers context only through customers/events.",
};

const config: Linter.Config[] = [
  {
    files: ["src/billing/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "(^|/)shipping(/|$)",
              message: "Billing has its own model; translate at the boundary instead.",
            },
            onlyPublishedEvents,
          ],
        },
      ],
    },
  },
  {
    files: ["src/shipping/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "(^|/)billing(/|$)",
              message: "Shipping has its own model; translate at the boundary instead.",
            },
            onlyPublishedEvents,
          ],
        },
      ],
    },
  },
];

export default config;
