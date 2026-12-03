import type { HighlighterCore, ThemedToken } from "shiki/core";

export type HighlightedLines = ThemedToken[][];

const THEME = "dark-plus";

/** Grammars for snippet files, keyed by file extension. Unknown extensions stay plain text. */
const GRAMMARS = {
  ts: () => import("@shikijs/langs/tsx"),
  tsx: () => import("@shikijs/langs/tsx"),
  go: () => import("@shikijs/langs/go"),
  yaml: () => import("@shikijs/langs/yaml"),
  yml: () => import("@shikijs/langs/yaml"),
  json: () => import("@shikijs/langs/json"),
  toml: () => import("@shikijs/langs/toml"),
  conf: () => import("@shikijs/langs/nginx"),
  properties: () => import("@shikijs/langs/properties"),
  sql: () => import("@shikijs/langs/sql"),
  hcl: () => import("@shikijs/langs/hcl"),
  lua: () => import("@shikijs/langs/lua"),
} as const;

type Extension = keyof typeof GRAMMARS;

const LANGUAGE_IDS: Record<Extension, string> = {
  ts: "tsx",
  tsx: "tsx",
  go: "go",
  yaml: "yaml",
  yml: "yaml",
  json: "json",
  toml: "toml",
  conf: "nginx",
  properties: "properties",
  sql: "sql",
  hcl: "hcl",
  lua: "lua",
};

let highlighterPromise: Promise<HighlighterCore> | undefined;
const loadedGrammars = new Set<string>();

function extensionOf(fileName: string): Extension | undefined {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  return extension in GRAMMARS ? (extension as Extension) : undefined;
}

/**
 * Loads shiki lazily with the VS Code Dark+ theme and the JavaScript regex engine (no
 * WebAssembly), so pages without code never download it. Grammars load per file type.
 */
function loadHighlighter(): Promise<HighlighterCore> {
  highlighterPromise ??= Promise.all([
    import("shiki/core"),
    import("shiki/engine/javascript"),
    import("@shikijs/themes/dark-plus"),
  ])
    .then(([{ createHighlighterCore }, { createJavaScriptRegexEngine }, darkPlus]) =>
      createHighlighterCore({
        langs: [],
        themes: [darkPlus.default],
        engine: createJavaScriptRegexEngine(),
      }),
    )
    .catch((error: unknown) => {
      // Allow a later retry (e.g. after a flaky network) instead of caching the failure.
      highlighterPromise = undefined;
      throw error;
    });
  return highlighterPromise;
}

/** Tokenizes a snippet into coloured lines, choosing the grammar from its file name. */
export async function highlightCode(code: string, fileName: string): Promise<HighlightedLines> {
  const extension = extensionOf(fileName);
  const highlighter = await loadHighlighter();
  if (!extension) return highlighter.codeToTokens(code, { lang: "text", theme: THEME }).tokens;
  const lang = LANGUAGE_IDS[extension];
  if (!loadedGrammars.has(lang)) {
    await highlighter.loadLanguage((await GRAMMARS[extension]()).default);
    loadedGrammars.add(lang);
  }
  return highlighter.codeToTokens(code, { lang, theme: THEME }).tokens;
}
