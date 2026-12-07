// ESLint flat config (eslint.config.ts) that keeps the legacy order model behind the
// anti-corruption layer. Only files in src/acl/ may import the legacy API's types; everything
// else reads the service's own Order model.
import type { Linter } from "eslint";

const config: Linter.Config[] = [
  {
    files: ["src/**/*.ts"],
    ignores: ["src/acl/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "(^|/)legacy(/|$)",
              message:
                "Read orders through the anti-corruption layer (src/acl), not the legacy API.",
            },
          ],
        },
      ],
    },
  },
];

export default config;
