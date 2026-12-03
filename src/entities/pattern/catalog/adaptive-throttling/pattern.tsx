import type { Pattern } from "@/entities/pattern/model/pattern";

export const adaptiveThrottlingPattern: Pattern = {
  slug: "adaptive-throttling",
  name: "Client-side Adaptive Throttling",
  nameKo: "클라이언트 적응형 스로틀링",
  aliases: [
    "adaptive throttling",
    "client-side throttling",
    "적응형 스로틀링",
    "requests accepts",
    "admission_control",
    "googleBreaker",
    "SRE breaker",
  ],
  kind: "pattern",
  category: "flow-control",
  summary: "클라이언트가 최근 거절 비율을 보고 서버에 보내기 전에 스스로 요청을 버립니다",
  description:
    "각 클라이언트가 최근 2분 동안 시도한 요청 수(requests)와 백엔드가 받아 준 수(accepts)를 셉니다. requests가 accepts의 K배를 넘으면 새 요청을 확률 max(0, (requests - K x accepts) / (requests + 1))로 네트워크에 보내기 전에 버립니다. 백엔드가 거절하는 데에도 자원이 들기 때문에, 거절될 요청을 클라이언트가 미리 덜 보냅니다. Google SRE 책이 소개했고, Envoy admission_control 필터와 go-zero, Kratos의 브레이커가 같은 식을 씁니다.",
  tags: ["Google SRE", "Envoy", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/adaptive-throttling/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/adaptive-throttling/AdaptiveThrottlingStory").then(
      (m) => m.AdaptiveThrottlingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/adaptive-throttling/AdaptiveThrottlingThumbnail").then(
      (m) => m.AdaptiveThrottlingThumbnail,
    ),
  sources: [
    {
      fileName: "adaptiveThrottle.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/adaptive-throttling/adaptiveThrottle.ts?raw"),
    },
    {
      fileName: "adaptive_throttle.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/adaptive-throttling/adaptive_throttle.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy (admission_control)",
      language: "config",
      load: () => import("@/snippets/adaptive-throttling/envoy.yaml?raw"),
    },
  ],
};
