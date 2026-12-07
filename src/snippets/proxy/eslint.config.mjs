// Only the proxy module may import the real report store. Everything else imports the proxy,
// so every call goes through the lazy loading and the checks it adds. Type-only imports of the
// shared interface stay allowed.
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

const realStore = {
  regex: "(^|/)reportStore$",
  allowTypeImports: true,
  message: "Import LazyReports from ./reportProxy; only the proxy builds the real store.",
};

export default defineConfig(
  {
    files: ["**/*.ts"],
    languageOptions: { parser: tseslint.parser },
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: {
      "@typescript-eslint/no-restricted-imports": ["error", { patterns: [realStore] }],
      // no-restricted-imports covers static imports only; this catches import("./reportStore").
      "no-restricted-syntax": [
        "error",
        {
          selector: "ImportExpression[source.value=/(^|\\u002f)reportStore$/]",
          message: realStore.message,
        },
      ],
    },
  },
  {
    files: ["**/reportProxy.ts"],
    rules: { "@typescript-eslint/no-restricted-imports": "off", "no-restricted-syntax": "off" },
  },
);
