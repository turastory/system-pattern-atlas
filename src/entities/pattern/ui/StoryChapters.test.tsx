import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";

function renderStory(text: string) {
  render(
    <MemoryRouter>
      <StoryChapters
        keywords={[
          { term: "2PC", gloss: "", slug: "two-phase-commit" },
          { term: "최소 한 번 전달", gloss: "", slug: "delivery-semantics" },
          { term: "트랜잭셔널 아웃박스", gloss: "" },
        ]}
        chapters={[{ title: "장", scene: null, body: [text] }]}
      />
    </MemoryRouter>,
  );
}

describe("StoryChapters marked text", () => {
  it("links a key term to its entry and keeps the highlighter stroke", () => {
    renderStory("이 아이디어가 **2PC(2단계 커밋)**입니다.");
    const link = screen.getByRole("link", { name: "2PC(2단계 커밋)" });
    expect(link).toHaveAttribute("href", "/patterns/two-phase-commit");
    expect(link.closest("mark")).toHaveClass("highlight");
  });

  it("matches a key term written shorter than the keyword", () => {
    renderStory("전달은 **최소 한 번(at-least-once)**입니다.");
    expect(screen.getByRole("link", { name: "최소 한 번(at-least-once)" })).toBeInTheDocument();
  });

  it("highlights a key term without an entry and doesn't link it", () => {
    renderStory("**트랜잭셔널 아웃박스**는 이 문서입니다.");
    const mark = screen.getByText("트랜잭셔널 아웃박스", { selector: "mark" });
    expect(mark.querySelector("a")).toBeNull();
  });

  it("draws other names bold and links [label](slug) plainly", () => {
    renderStory("__릴레이__가 보내고, [멱등 컨슈머](idempotent-consumer)가 거릅니다.");
    expect(screen.getByText("릴레이", { selector: "strong" })).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "멱등 컨슈머" });
    expect(link).toHaveAttribute("href", "/patterns/idempotent-consumer");
    expect(link.closest("mark")).toBeNull();
  });

  it("links a chapter's keyword to the chapter", () => {
    render(
      <MemoryRouter initialEntries={["/patterns/x"]}>
        <StoryChapters chapters={[{ keyword: "CDC", title: "장", scene: null, body: [] }]} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "CDC" })).toHaveAttribute(
      "href",
      "/patterns/x#chapter-1",
    );
  });

  it("doesn't take a keyword that is only the start of a longer word", () => {
    render(
      <MemoryRouter>
        <StoryChapters
          keywords={[
            { term: "retry", gloss: "", slug: "retry" },
            { term: "retryThrottling", gloss: "" },
          ]}
          chapters={[{ title: "장", scene: null, body: ["**retryThrottling** caps retries."] }]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText("retryThrottling", { selector: "mark" }).querySelector("a")).toBeNull();
  });

  it("matches an English plural of a keyword", () => {
    render(
      <MemoryRouter>
        <StoryChapters
          keywords={[{ term: "Idempotency key", gloss: "", slug: "idempotency-key" }]}
          chapters={[
            { title: "장", scene: null, body: ["**Idempotency keys** let you retry POSTs."] },
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Idempotency keys" })).toHaveAttribute(
      "href",
      "/patterns/idempotency-key",
    );
  });

  it("doesn't stretch a term without a parenthesis to a longer keyword", () => {
    render(
      <MemoryRouter>
        <StoryChapters
          keywords={[
            { term: "Deadlock", gloss: "" },
            { term: "Deadlock detection", gloss: "", slug: "deadlock" },
          ]}
          chapters={[{ title: "장", scene: null, body: ["A **deadlock** stops both."] }]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText("deadlock", { selector: "mark" }).querySelector("a")).toBeNull();
  });
});
