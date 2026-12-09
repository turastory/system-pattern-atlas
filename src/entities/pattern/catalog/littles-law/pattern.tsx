import type { Pattern } from "@/entities/pattern/model/pattern";

export const littlesLawPattern: Pattern = {
  slug: "littles-law",
  name: "Little's Law",
  nameKo: "리틀의 법칙",
  aliases: ["L = λW", "Little's law", "Little's theorem", "Little의 법칙", "리틀 법칙"],
  kind: "law",
  category: "performance-laws",
  summary: "안정 상태의 시스템 안 평균 요청 수는 평균 도착률과 평균 체류 시간의 곱입니다",
  description:
    "John D. C. Little이 1961년에 증명한 L = λW입니다. 대기 시스템 안의 평균 항목 수 L은 평균 도착률 λ와 항목이 머무는 평균 시간 W의 곱입니다. 도착이나 서비스 시간의 분포, 서버 수, 처리 순서에 대한 가정 없이 평균이 존재하기만 하면 성립하고, 유한한 구간에서는 같은 구간의 평균끼리 정확히 맞습니다. 측정한 두 값으로 나머지를 구하고, 워커와 커넥션 풀 크기를 어림하고, 지연 히스토그램만으로 평균 동시 요청 수를 냅니다. go test 안에서 워커 풀을 가진 실제 HTTP 서버에 열린 루프 부하를 걸어, 도착률과 풀 크기를 바꿔 가며 L과 λW를 비교하고 처리 용량을 넘어 평균이 정해지지 않는 경우까지 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["Queueing theory", "Go", "TypeScript", "Prometheus"],
  loadGuide: () => import("@/entities/pattern/catalog/littles-law/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/littles-law/LittlesLawStory").then((m) => m.LittlesLawStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/littles-law/LittlesLawThumbnail").then(
      (m) => m.LittlesLawThumbnail,
    ),
  sources: [
    {
      fileName: "little.ts",
      role: "TypeScript (a meter that keeps L as a time average, λ and W over one window, and a pool size from throughput, service time and utilization)",
      language: "typescript",
      load: () => import("@/snippets/littles-law/little.ts?raw"),
    },
    {
      fileName: "little.go",
      role: "Go (the same meter as HTTP middleware; the recorded runs on this page measure an httptest server with it)",
      language: "go",
      load: () => import("@/snippets/littles-law/little.go?raw"),
    },
    {
      fileName: "prometheus-rules.yml",
      role: "Prometheus recording rules for λ, W, λW and the in-flight gauge average; checked and unit-tested with promtool 3.5.0",
      language: "config",
      load: () => import("@/snippets/littles-law/prometheus-rules.yml?raw"),
    },
  ],
};
