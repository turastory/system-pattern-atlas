import type { Pattern } from "@/entities/pattern/model/pattern";

export const retryBudgetPattern: Pattern = {
  slug: "retry-budget",
  name: "Retry Budget",
  nameKo: "재시도 예산",
  aliases: [
    "retry ratio",
    "retry limit",
    "retry throttling",
    "retry quota",
    "재시도 비율",
    "retryThrottling",
    "maxTokens",
    "tokenRatio",
    "retry_budget",
    "RetryBudget",
  ],
  kind: "pattern",
  category: "retry",
  summary: "전체 요청 대비 재시도 비율에 상한을 둡니다",
  description:
    "재시도할 수 있는 양을 전체 요청이나 성공 수에 비례하게 묶습니다. 실패가 드물면 재시도가 평소대로 나가고, 많은 요청이 함께 실패하면 예산이 바닥나 재시도 없이 바로 실패합니다. 장애 중 재시도로 부하가 몇 배로 불어나는 것을 막는 대신, 다시 보냈으면 성공했을 요청 일부를 포기합니다.",
  tags: ["gRPC", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/retry-budget/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/retry-budget/RetryBudgetDemo").then(
      (m) => m.RetryBudgetDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/retry-budget/RetryBudgetStory").then(
      (m) => m.RetryBudgetStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/retry-budget/RetryBudgetThumbnail").then(
      (m) => m.RetryBudgetThumbnail,
    ),
  sources: [
    {
      fileName: "budget.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/retry-budget/budget.ts?raw"),
    },
    {
      fileName: "budget.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/retry-budget/budget.go?raw"),
    },
    {
      fileName: "service-config.json",
      role: "gRPC service config",
      language: "config",
      load: () => import("@/snippets/retry-budget/service-config.json?raw"),
    },
  ],
};
