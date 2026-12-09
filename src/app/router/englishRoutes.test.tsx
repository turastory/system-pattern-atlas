import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeAll, describe, expect, it } from "vitest";

import { routes } from "@/app/router/routes";
import { findPatternBySlug } from "@/entities/pattern/catalog";
import { GROUPS, KEYWORDS } from "@/entities/pattern/catalog/generated/taxonomy";
import { loadCatalogText } from "@/entities/pattern/i18n/catalogText";
import { CATALOG_TEXT_EN } from "@/entities/pattern/i18n/en";
import { LocaleProvider, type Locale } from "@/shared/i18n/locale";

/** Renders the app as a language serves it: English under its own `/en` basename. */
function renderIn(locale: Locale, path: string) {
  const basename = locale === "en" ? "/en" : "/";
  const router = createMemoryRouter(routes, {
    basename,
    initialEntries: [locale === "en" ? `/en${path}` : path],
  });
  render(
    <LocaleProvider locale={locale}>
      <RouterProvider router={router} />
    </LocaleProvider>,
  );
  return router;
}

const HANGUL = /[가-힣]/;

describe("English pages", () => {
  beforeAll(() => {
    // jsdom has no scrolling; a detail page scrolls to a linked section once its guidance loads.
    Element.prototype.scrollIntoView ??= () => {};
    return loadCatalogText("en");
  });

  it("shows the site chrome, group tabs and planned keywords in English", () => {
    renderIn("en", "/");
    expect(screen.getByRole("searchbox", { name: "Search patterns" })).toHaveAttribute(
      "placeholder",
      "Search by name or symptom",
    );
    const tabs = within(screen.getByRole("group", { name: "Categories" }));
    expect(tabs.getAllByRole("button").map((tab) => tab.firstChild?.textContent)).toEqual([
      "All",
      ...GROUPS.map((group) => group.label),
    ]);
    expect(screen.getByRole("link", { name: "All topics" })).toHaveAttribute("href", "/en/roadmap");
    // Planned keywords read in English too (checked while any keyword is still planned).
    const planned = KEYWORDS.find((keyword) => !findPatternBySlug(keyword.slug));
    if (planned) {
      expect(screen.getByText(CATALOG_TEXT_EN.keywords[planned.slug] ?? "")).toBeInTheDocument();
    }

    // The language menu names Korean in Korean; everything else in the chrome is English.
    const header = screen.getByRole("banner").cloneNode(true) as HTMLElement;
    for (const korean of header.querySelectorAll('[lang="ko"]')) korean.remove();
    expect(header.textContent).not.toMatch(HANGUL);
    expect(screen.getByRole("contentinfo").textContent).not.toMatch(HANGUL);
  });

  it("titles a pattern once in English and writes its guidance and simulation in English", async () => {
    renderIn("en", "/patterns/circuit-breaker");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Circuit Breaker$/);
    expect(document.title).toBe("Circuit Breaker | System Pattern Atlas");
    // The guide and the story load lazily; a busy test host can take longer than the default 1 s.
    const cases = await screen.findByRole("region", { name: "In practice" }, { timeout: 5000 });
    expect(within(cases).getByText("Shopify Semian")).toBeInTheDocument();
    const alternatives = screen.getByRole("region", { name: "Alternatives" });
    expect(within(alternatives).getByText("Timeout")).toBeInTheDocument();
    const related = screen.getByRole("region", { name: "Related" });
    expect(within(related).getByText("Retry Storm")).toBeInTheDocument();
    const story = screen.getByRole("region", { name: "How it works" });
    expect(
      await within(story).findByRole(
        "heading",
        { name: /Wait, then close on trial calls/ },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(story.textContent).not.toMatch(HANGUL);
  });

  it("keeps the Korean pages as they were", async () => {
    renderIn("ko", "/patterns/circuit-breaker");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("서킷 브레이커");
    expect(await screen.findByRole("region", { name: "When to use" })).toBeInTheDocument();
  });

  it("links back to the roadmap in English", async () => {
    const router = renderIn("en", "/roadmap");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("All topics");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Topic" }), "retry");
    expect(router.state.location.search).toBe("?category=retry");
  });
});
