import type { Pattern } from "@/entities/pattern/model/pattern";

export const errorBudgetPattern: Pattern = {
  slug: "error-budget",
  name: "Error Budget",
  nameKo: "오류 예산",
  aliases: [
    "error budget policy",
    "오류 예산 정책",
    "에러 버짓",
    "release freeze",
    "배포 동결",
    "request-based SLO",
    "windows-based SLO",
  ],
  kind: "concept",
  category: "detect",
  summary: "SLO가 허용하는 실패량을 예산처럼 쓰고 남은 양으로 배포 속도를 정합니다",
  description:
    "오류 예산은 100%에서 SLO를 뺀 만큼의 실패 허용량입니다. 4주 동안 요청 300만 건에 99.9% SLO를 두면 실패 3,000건이 예산입니다. Google SRE 책은 측정한 가용성이 SLO 위에 있는 동안 릴리스를 내보내고, 예산을 다 쓰면 릴리스를 잠시 멈춘다고 설명합니다. SRE Workbook의 예시 정책은 예산을 넘기면 P0 문제와 보안 수정 말고는 변경을 멈추고, 한 장애가 예산의 20%를 넘게 쓰면 포스트모템을 씁니다. 예산을 요청으로 세느냐 시간 창으로 세느냐에 따라 같은 장애가 쓰는 양이 달라집니다.",
  tags: [
    "Google SRE",
    "SRE Workbook",
    "Google Cloud Monitoring",
    "Prometheus",
    "PromQL",
    "TypeScript",
    "Go",
    "error-budget-rules.yml",
  ],
  loadGuide: () => import("@/entities/pattern/catalog/error-budget/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/error-budget/ErrorBudgetStory").then(
      (m) => m.ErrorBudgetStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/error-budget/ErrorBudgetThumbnail").then(
      (m) => m.ErrorBudgetThumbnail,
    ),
  sources: [
    {
      fileName: "errorBudget.ts",
      role: "TypeScript (the budget from an objective, its use counted in requests and in windows, and the example policy: freeze features once spent, postmortem over 20%)",
      language: "typescript",
      load: () => import("@/snippets/error-budget/errorBudget.ts?raw"),
    },
    {
      fileName: "budget.go",
      role: "Go (the same budget and policy as a ledger a release tool can ask before it ships a change)",
      language: "go",
      load: () => import("@/snippets/error-budget/budget.go?raw"),
    },
    {
      fileName: "error-budget-rules.yml",
      role: "Prometheus rules (the share of a 28-day budget left for a 99.9% SLO, and a ticket once it is spent), checked with promtool check rules and promtool test rules",
      language: "config",
      load: () => import("@/snippets/error-budget/error-budget-rules.yml?raw"),
    },
  ],
};
