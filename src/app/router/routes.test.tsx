import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";

import { PATTERNS } from "@/entities/pattern/catalog";
import { GROUPS, KEYWORDS } from "@/entities/pattern/catalog/generated/taxonomy";
import { ROADMAP_TOPICS } from "@/entities/pattern/catalog/roadmap";
import {
  roadmapEntryAnchor,
  roadmapEntryDestination,
} from "@/entities/pattern/catalog/roadmapLinks";
import { patternPath } from "@/entities/pattern/model/pattern";

import { routes } from "@/app/router/routes";

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

/** Opens a detail page and waits for its guidance sections, which load after the header. */
async function renderDetailAt(path: string) {
  const router = renderAt(path);
  // The detail page is lazy-loaded; under the coverage run it can take more than the default 1 s.
  await screen.findByRole("region", { name: "When to use" }, { timeout: 10_000 });
  return router;
}

const PLANNED = ROADMAP_TOPICS.flatMap((topic) =>
  topic.entries.map((entry) => ({ topic, entry })),
).findLast(({ entry }) => entry.priority !== "완료");
const WRITTEN = ROADMAP_TOPICS.flatMap((topic) =>
  topic.entries.map((entry) => ({ topic, entry })),
).find(({ topic, entry }) => roadmapEntryDestination(topic, entry).href);

describe("catalog page", () => {
  it("counts every collected keyword once and the written entries as published", () => {
    renderAt("/");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("시스템 패턴 사전");
    expect(screen.getByRole("status")).toHaveTextContent(
      `${KEYWORDS.length}개 항목, 공개 ${PATTERNS.length}개`,
    );
    const itemLinks = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href") ?? "")
      .filter((href) => /^\/(patterns\/|concepts\/|roadmap\?)/.test(href));
    expect(new Set(itemLinks).size).toBe(KEYWORDS.length);
  });

  it("uses the groups as category tabs, MVP groups first", () => {
    renderAt("/");
    const tabs = within(screen.getByRole("group", { name: "카테고리" }));
    expect(tabs.getAllByRole("button").map((button) => button.firstChild?.textContent)).toEqual([
      "전체",
      ...GROUPS.map((group) => group.labelKo),
    ]);
    expect(tabs.getByRole("button", { name: "전체" })).toHaveAttribute("aria-pressed", "true");
  });

  it("switches to a group and shows only its topics", async () => {
    const router = renderAt("/");
    const tabs = within(screen.getByRole("group", { name: "카테고리" }));
    await userEvent.click(tabs.getByRole("button", { name: "장애 유형" }));
    expect(router.state.location.search).toBe("?category=failure-modes");
    const groups = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(groups).toEqual(["장애 유형"]);
    const topics = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(topics).toContain("과부하와 증폭");
    expect(topics).not.toContain("재시도");
  });

  it("filters cards as the user types and keeps the query in the URL", async () => {
    const router = renderAt("/");
    await userEvent.type(screen.getByRole("searchbox", { name: "패턴 검색" }), "브레이커");
    await waitFor(() =>
      expect(router.state.location.search).toBe("?q=%EB%B8%8C%EB%A0%88%EC%9D%B4%EC%BB%A4"),
    );
    expect(screen.getByRole("link", { name: /서킷 브레이커/ })).toHaveAttribute(
      "href",
      "/patterns/circuit-breaker",
    );
  });

  it("ignores an unknown category in the URL", () => {
    renderAt("/?category=nope");
    const tabs = within(screen.getByRole("group", { name: "카테고리" }));
    expect(tabs.getByRole("button", { name: "전체" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("roadmap", () => {
  it("lists planned keywords with their stage and links written entries to their pages", async () => {
    if (!WRITTEN) throw new Error("No written entry");
    const { unmount } = render(
      <RouterProvider
        router={createMemoryRouter(routes, {
          initialEntries: [`/roadmap?category=${WRITTEN.topic.id}`],
        })}
      />,
    );
    const written = document.getElementById(roadmapEntryAnchor(WRITTEN.topic, WRITTEN.entry));
    expect(written).not.toBeNull();
    expect(within(written as HTMLElement).getByRole("link")).toHaveAttribute(
      "href",
      roadmapEntryDestination(WRITTEN.topic, WRITTEN.entry).href,
    );
    unmount();
    // Planned rows show their stage (checked while any keyword is still planned).
    if (PLANNED) {
      renderAt(`/roadmap?category=${PLANNED.topic.id}`);
      const row = document.getElementById(roadmapEntryAnchor(PLANNED.topic, PLANNED.entry));
      expect(row).not.toBeNull();
      expect(
        within(row as HTMLElement).getByText(`준비 중 · ${PLANNED.entry.priority}`),
      ).toBeInTheDocument();
    }
  });
});

describe("pattern detail page", () => {
  it("serves concepts under /concepts and patterns under /patterns", () => {
    for (const pattern of PATTERNS)
      expect(patternPath(pattern)).toMatch(/^\/(patterns|concepts)\//);
    const router = renderAt("/concepts/circuit-breaker");
    expect(router.state.location.pathname).toBe("/patterns/circuit-breaker");
  });

  it("shows breadcrumbs to the group and the topic", async () => {
    await renderDetailAt("/patterns/circuit-breaker");
    const breadcrumb = within(screen.getByRole("navigation", { name: "현재 위치" }));
    expect(breadcrumb.getByRole("link", { name: "전체" })).toHaveAttribute("href", "/");
    expect(breadcrumb.getByRole("link", { name: "회복력" })).toHaveAttribute(
      "href",
      "/?category=resilience",
    );
    expect(breadcrumb.getByRole("link", { name: "차단과 격리" })).toHaveAttribute(
      "href",
      "/?category=isolation",
    );
    expect(breadcrumb.getByText("서킷 브레이커")).toHaveAttribute("aria-current", "page");
  });

  it("renders the sections in the documented order", async () => {
    await renderDetailAt("/patterns/circuit-breaker");
    const labels = [
      "How it works",
      "When to use",
      "When not to use",
      "Alternatives",
      "Related",
      "In practice",
      "Code",
    ];
    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings.map((heading) => heading.textContent?.replace("#", "").trim())).toEqual(labels);
    const toc = within(screen.getByRole("navigation", { name: "이 페이지의 섹션" }));
    expect(toc.getAllByRole("link")[0]).toHaveAttribute(
      "href",
      "/patterns/circuit-breaker#how-it-works",
    );
  });

  it("switches between the TypeScript, Go and config examples", async () => {
    await renderDetailAt("/patterns/circuit-breaker");
    const code = screen.getByRole("region", { name: "Code" });
    const fileTabs = within(within(code).getByRole("tablist", { name: "예제 파일" }));
    expect(fileTabs.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "TypeScript",
      "Go",
      "Resilience4j (Spring Boot)",
    ]);
    await userEvent.click(fileTabs.getByRole("tab", { name: "Go" }));
    // The source loads lazily; under a loaded CI runner it can take past the 1s default.
    await waitFor(
      () =>
        expect(screen.getByLabelText("circuit_breaker.go 소스 코드")).toHaveTextContent(
          "package circuitbreaker",
        ),
      { timeout: 5000 },
    );
  });

  it.each(PATTERNS.map((pattern) => [pattern.slug, pattern] as const))(
    "renders %s with its story",
    async (_slug, pattern) => {
      renderAt(patternPath(pattern));
      const story = await screen.findByRole("region", { name: "How it works" });
      // The story chunk loads lazily; under a loaded CI runner it can take past the 1s default.
      await waitFor(
        () => expect(story.querySelector('[aria-busy="false"]')).not.toBeEmptyDOMElement(),
        { timeout: 5000 },
      );
    },
  );

  it("shows a not-found view for an unknown slug", () => {
    renderAt("/patterns/unknown");
    expect(screen.getByRole("heading", { name: "페이지를 찾을 수 없어요" })).toBeInTheDocument();
  });
});
