// ESLint flat config (eslint.config.ts) that keeps technology out of the hexagon. Files under
// src/orders/core may not import a database driver, an HTTP server or client library, or any
// adapter; adapters may not import driving adapters.
import type { Linter } from "eslint";

const config: Linter.Config[] = [
  {
    files: ["src/orders/core/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "node:sqlite", message: "Talk to storage through the OrderStore port." },
            { name: "node:http", message: "HTTP belongs in a driving or driven adapter." },
          ],
          patterns: [
            {
              regex: "(^|/)(adapters|drivers)(/|$)",
              message: "The core declares ports; adapters depend on the core, not the reverse.",
            },
            {
              regex: "^(pg|mysql2|undici|axios|express)(/|$)",
              message: "Technology libraries belong in adapters.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/orders/adapters/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "(^|/)drivers(/|$)",
              message: "Driven adapters do not call driving adapters.",
            },
          ],
        },
      ],
    },
  },
];

export default config;
