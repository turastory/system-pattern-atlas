import { beforeAll, describe, expect, it } from "vitest";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import { loadCatalogText, localizePattern } from "@/entities/pattern/i18n/catalogText";
import {
  buildPatternMarkdown,
  loadPatternMarkdown,
} from "@/features/copy-page/model/patternMarkdown";

const PAGE_URL = "https://atlas.example/patterns/circuit-breaker?q=breaker#tradeoffs";

function requirePattern(slug: string) {
  const pattern = findPatternBySlug(slug);
  if (!pattern) throw new Error(`Missing pattern: ${slug}`);
  return pattern;
}

describe("buildPatternMarkdown", () => {
  it("renders every page section with the examples inlined", async () => {
    const breaker = requirePattern("circuit-breaker");
    const markdown = buildPatternMarkdown(
      breaker,
      await breaker.loadGuide(),
      [{ fileName: "circuitBreaker.ts", role: "TypeScript", code: "export const a = 1;\n\n" }],
      PAGE_URL,
    );

    expect(markdown).toContain("# 서킷 브레이커 (Circuit Breaker)");
    expect(markdown).toContain("Source: https://atlas.example/patterns/circuit-breaker\n");
    expect(markdown).toContain("## When to use\n\n- 네트워크 너머 의존성을 부를 때.");
    expect(markdown).toContain("## When not to use");
    expect(markdown).not.toContain("## Trade-offs");
    expect(markdown).toContain("## In practice");
    expect(markdown).toContain("(https://shopify.engineering/circuit-breaker-misconfigured)");
    expect(markdown).toContain("## Alternatives");
    expect(markdown).toContain(
      "### TypeScript: circuitBreaker.ts\n\n```ts\nexport const a = 1;\n```",
    );
    expect(markdown.endsWith("\n")).toBe(true);
  });

  it("uses a longer fence when the code contains backticks", async () => {
    const breaker = requirePattern("circuit-breaker");
    const markdown = buildPatternMarkdown(
      breaker,
      await breaker.loadGuide(),
      [{ fileName: "a.ts", role: "TypeScript", code: "const s = ```nested```;" }],
      PAGE_URL,
    );

    expect(markdown).toContain("````ts\nconst s = ```nested```;\n````");
  });

  it("omits the examples section when there are no sources", async () => {
    const breaker = requirePattern("circuit-breaker");
    const markdown = buildPatternMarkdown(breaker, await breaker.loadGuide(), [], PAGE_URL);

    expect(markdown).not.toContain("## Examples");
  });
});

describe("loadPatternMarkdown", () => {
  it("loads every example file", async () => {
    const markdown = await loadPatternMarkdown(requirePattern("circuit-breaker"), PAGE_URL);

    expect(markdown).toContain("## Examples");
    expect(markdown).toContain("### TypeScript: circuitBreaker.ts");
    expect(markdown).toContain("### Go: circuit_breaker.go\n\n```go");
    expect(markdown).toContain("### Resilience4j (Spring Boot): application.yml\n\n```yml");
  });
});

describe("English page copy", () => {
  beforeAll(() => loadCatalogText("en"));

  it("titles the page once in English and writes the guidance in English", async () => {
    const breaker = localizePattern(requirePattern("circuit-breaker"), "en");
    const markdown = await loadPatternMarkdown(
      breaker,
      "https://atlas.example/en/patterns/circuit-breaker",
      "en",
    );
    expect(markdown.startsWith("# Circuit Breaker\n")).toBe(true);
    expect(markdown).toContain("## When to use\n\n- When you call a dependency across the network");
  });
});
