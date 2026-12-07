import type { Pattern } from "@/entities/pattern/model/pattern";

export const burnRateAlertPattern: Pattern = {
  slug: "burn-rate-alert",
  name: "Burn Rate Alert",
  nameKo: "소진율 알림",
  aliases: [
    "burn rate",
    "multiwindow multi-burn-rate",
    "multi-window multi-burn-rate",
    "SLO alerting",
    "번 레이트",
    "소진율",
    "오류 예산 소진",
    "SLO 알림",
  ],
  kind: "pattern",
  category: "detect",
  summary: "오류 예산이 줄어드는 속도로 알림을 겁니다",
  description:
    "SLO를 지키는 데 맞춘 알림입니다. 소진율은 서비스가 SLO에 비해 오류 예산을 얼마나 빨리 쓰는지로, 오류율을 예산 비율로 나눈 값입니다. 1이면 SLO 기간 끝에 예산이 꼭 0이 되고, 1시간 창에서 14.4이면 30일 예산의 2%를 쓴 것입니다. Google SRE Workbook은 1시간에 2%와 6시간에 5%를 페이지로, 3일에 10%를 티켓으로 시작하라고 권합니다. 긴 창마다 1/12 길이의 짧은 창을 붙여 둘 다 넘을 때만 알리면, 오류가 멈춘 뒤 알림도 곧 멈춥니다.",
  tags: ["Google SRE", "SLO", "Prometheus", "PromQL", "TypeScript", "Go", "burn-rate-rules.yml"],
  loadGuide: () => import("@/entities/pattern/catalog/burn-rate-alert/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/burn-rate-alert/BurnRateStory").then((m) => m.BurnRateStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/burn-rate-alert/BurnRateThumbnail").then(
      (m) => m.BurnRateThumbnail,
    ),
  sources: [
    {
      fileName: "burnRate.ts",
      role: "TypeScript (burn rate, budget spent, detection time, and the page or ticket decision of burn-rate-rules.yml)",
      language: "typescript",
      load: () => import("@/snippets/burn-rate-alert/burnRate.ts?raw"),
    },
    {
      fileName: "burnrate.go",
      role: "Go (the same window pairs and decision, for a service that evaluates its own SLO)",
      language: "go",
      load: () => import("@/snippets/burn-rate-alert/burnrate.go?raw"),
    },
    {
      fileName: "burn-rate-rules.yml",
      role: "Prometheus rules (error ratios over five windows, a multiwindow multi-burn-rate page and a ticket), checked with promtool check rules and promtool test rules",
      language: "config",
      load: () => import("@/snippets/burn-rate-alert/burn-rate-rules.yml?raw"),
    },
  ],
};
