import type { Pattern } from "@/entities/pattern/model/pattern";

export const sliSloPattern: Pattern = {
  slug: "sli-slo",
  name: "SLI and SLO",
  nameKo: "SLI와 SLO",
  aliases: [
    "service level objective",
    "service level indicator",
    "SLA",
    "서비스 수준 목표",
    "서비스 수준 지표",
    "가용성",
    "availability",
    "rolling window",
    "롤링 창",
  ],
  kind: "concept",
  category: "detect",
  summary: "서비스 수준을 재는 지표와 그 목표 값",
  description:
    "SLI(service level indicator)는 서비스 수준의 한 측면을 정량으로 잰 지표이고, SLO(service level objective)는 SLI가 도달해야 할 목표 값입니다. SRE Workbook은 SLI를 좋은 이벤트 수를 전체 이벤트 수로 나눈 비율로 두라고 합니다. 가용성은 5xx가 아닌 요청의 비율, 지연은 임계값보다 빨리 끝난 요청의 비율이 됩니다. 같은 요청도 어디서 세느냐에 따라 SLI가 달라집니다. 서버 안에서 센 지표는 서버에 닿지 못한 요청을 놓칩니다. 목표는 4주 같은 창 위에서 판정하고, 롤링 창과 달력 창은 같은 장애를 다르게 셉니다.",
  tags: [
    "Google SRE",
    "SRE Workbook",
    "Prometheus",
    "client_golang",
    "PromQL",
    "nginx",
    "TypeScript",
    "Go",
    "slo-rules.yml",
  ],
  loadGuide: () => import("@/entities/pattern/catalog/sli-slo/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/sli-slo/SliSloStory").then((m) => m.SliSloStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/sli-slo/SliSloThumbnail").then((m) => m.SliSloThumbnail),
  sources: [
    {
      fileName: "sli.ts",
      role: "TypeScript (availability and latency SLIs as good over valid events, the SLO check, and rolling and calendar windows; the window scene runs this code)",
      language: "typescript",
      load: () => import("@/snippets/sli-slo/sli.ts?raw"),
    },
    {
      fileName: "sli.go",
      role: "Go (an HTTP middleware that records each request's status and duration, and the good and valid counts of both SLIs; the recorded run's service used the middleware)",
      language: "go",
      load: () => import("@/snippets/sli-slo/sli.go?raw"),
    },
    {
      fileName: "slo-rules.yml",
      role: "Prometheus rules (both SLIs over 5 minutes and 28 days, and a ticket when 28-day availability misses 99.9%), checked with promtool check rules and promtool test rules",
      language: "config",
      load: () => import("@/snippets/sli-slo/slo-rules.yml?raw"),
    },
  ],
};
