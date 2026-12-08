// Vitest config for a test-driven loop on a small TypeScript package (src/*.ts next to
// src/*.test.ts). `vitest` with no arguments watches the files and reruns the affected tests on
// every save; `vitest run --coverage` runs once and reports which lines and branches no test
// reached. Coverage points at untested code; it does not say how good the tests are, so no
// threshold is set here.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts"],
      reporter: ["text", "json-summary"],
    },
  },
});
