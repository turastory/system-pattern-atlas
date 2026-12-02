import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import type { Pattern, PatternGuide } from "@/entities/pattern/model/pattern";
import { PatternDetail } from "@/widgets/pattern-detail/ui/PatternDetail";

function requireBreaker() {
  const breaker = findPatternBySlug("circuit-breaker");
  if (!breaker) throw new Error("Missing pattern: circuit-breaker");
  return breaker;
}

// The story and its scenes load lazily; let them finish before the test environment is torn down.
async function waitForStory() {
  expect(
    await screen.findByRole(
      "heading",
      { name: /장애 난 의존성을 계속 부르기/ },
      { timeout: 10_000 },
    ),
  ).toBeInTheDocument();
}

describe("PatternDetail", () => {
  it("shows the header first, then offers a retry when the guidance fails to load", async () => {
    const breaker = requireBreaker();
    const guide = await breaker.loadGuide();
    const loadGuide = vi
      .fn<() => Promise<PatternGuide>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(guide);
    const pattern: Pattern = { ...breaker, loadGuide };

    render(
      <MemoryRouter initialEntries={["/patterns/circuit-breaker"]}>
        <PatternDetail pattern={pattern} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("서킷 브레이커");
    expect(screen.getByLabelText("설명을 불러오는 중")).toHaveAttribute("aria-busy", "true");

    expect(await screen.findByRole("alert")).toHaveTextContent("설명을 불러오지 못했어요");
    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByRole("region", { name: "When to use" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(loadGuide).toHaveBeenCalledTimes(2);
    await waitForStory();
  }, 20_000);

  it("lists sourced cases and the failures the pattern prevents, linked both ways", async () => {
    render(
      <MemoryRouter initialEntries={["/patterns/circuit-breaker"]}>
        <PatternDetail pattern={requireBreaker()} />
      </MemoryRouter>,
    );

    const cases = await screen.findByRole("region", { name: "In practice" });
    expect(
      within(cases).getByRole("link", {
        name: "Shopify Engineering: Your Circuit Breaker is Misconfigured",
      }),
    ).toHaveAttribute("href", "https://shopify.engineering/circuit-breaker-misconfigured");

    const related = screen.getByRole("region", { name: "Related" });
    expect(within(related).getByText("재시도 폭주")).toBeInTheDocument();
    await waitForStory();
  }, 20_000);
});
