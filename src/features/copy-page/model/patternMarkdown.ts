import { findPatternBySlug } from "@/entities/pattern/catalog";
import type { Pattern, PatternGuide } from "@/entities/pattern/model/pattern";
import type { Locale } from "@/shared/i18n/locale";

export interface LoadedSource {
  readonly fileName: string;
  readonly role: string;
  readonly code: string;
}

/** Markdown fence info string for a file name, e.g. `Tabs.tsx` -> `tsx`. */
function fenceLanguage(fileName: string): string {
  const extension = fileName.split(".").pop() ?? "";
  return extension === fileName ? "" : extension;
}

/** A fence long enough that backtick runs inside the code cannot close it early. */
function fence(code: string): string {
  const longestRun = Math.max(2, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  return "`".repeat(longestRun + 1);
}

function bulletList(items: readonly string[]): string {
  return items.map((item) => `- ${item}`).join("\n");
}

/** Canonical page URL: no catalog search query and no section hash. */
function canonicalUrl(pageUrl: string): string {
  const page = new URL(pageUrl);
  page.search = "";
  page.hash = "";
  return page.toString();
}

/** URL of another pattern's page, resolved next to the current page URL. */
function siblingPageUrl(pageUrl: string, slug: string): string {
  return new URL(slug, canonicalUrl(pageUrl)).toString();
}

/**
 * Renders a pattern page as Markdown for LLMs: the same sections the page shows, with the
 * implementation files inlined. The live demo has no text form, so it is left out.
 */
export function buildPatternMarkdown(
  pattern: Pattern,
  guide: PatternGuide,
  sources: readonly LoadedSource[],
  pageUrl: string,
  locale: Locale = "ko",
): string {
  const parts: string[] = [
    locale === "en" ? `# ${pattern.name}` : `# ${pattern.nameKo} (${pattern.name})`,
    `Source: ${canonicalUrl(pageUrl)}`,
    `> ${pattern.description}`,
  ];

  if (pattern.aliases.length > 0) {
    parts.push(`Also known as: ${pattern.aliases.join(", ")}`);
  }

  if (guide.origin) {
    parts.push(`Name origin: ${guide.origin}`);
  }

  parts.push("## When to use", bulletList(guide.whenToUse));
  parts.push("## When not to use", bulletList(guide.whenNotToUse));
  parts.push("## Trade-offs", bulletList(guide.tradeoffs));
  parts.push(
    "## In practice",
    bulletList(
      guide.cases.map(
        (item) => `${item.title}: ${item.scenario} ([${item.sourceLabel}](${item.sourceUrl}))`,
      ),
    ),
  );

  parts.push(
    "## Alternatives",
    bulletList(
      guide.alternatives.map((alternative) => {
        const target = alternative.slug ? findPatternBySlug(alternative.slug) : undefined;
        const name = target
          ? `[${alternative.name}](${siblingPageUrl(pageUrl, target.slug)})`
          : alternative.name;
        return `${name}: ${alternative.reason}`;
      }),
    ),
  );

  if (sources.length > 0) {
    parts.push(
      "## Examples",
      "Minimal code that shows the behavior. TypeScript and Go examples pass their tests; config examples pass a validator.",
    );
    for (const source of sources) {
      const code = source.code.trimEnd();
      const marks = fence(code);
      parts.push(
        `### ${source.role}: ${source.fileName}`,
        `${marks}${fenceLanguage(source.fileName)}\n${code}\n${marks}`,
      );
    }
  }

  return `${parts.join("\n\n")}\n`;
}

/** Loads the guidance and every implementation file of a pattern, then renders it as Markdown. */
export async function loadPatternMarkdown(
  pattern: Pattern,
  pageUrl: string,
  locale: Locale = "ko",
): Promise<string> {
  const [guide, sources] = await Promise.all([
    pattern.loadGuide(),
    Promise.all(
      pattern.sources.map(async (source) => ({
        fileName: source.fileName,
        role: source.role,
        code: (await source.load()).default,
      })),
    ),
  ]);
  return buildPatternMarkdown(pattern, guide, sources, pageUrl, locale);
}
