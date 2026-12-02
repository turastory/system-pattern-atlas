import type { Pattern } from "@/entities/pattern/model/pattern";

export const circuitBreakerPattern: Pattern = {
  slug: "circuit-breaker",
  name: "Circuit Breaker",
  nameKo: "서킷 브레이커",
  aliases: ["회로 차단기", "breaker", "Hystrix", "Resilience4j", "CallNotPermittedException"],
  kind: "pattern",
  category: "isolation",
  summary: "실패가 이어지는 대상을 잠시 호출하지 않고 바로 실패시킵니다",
  description:
    "원격 호출의 실패율이 기준을 넘으면 회로를 열고, 한동안 호출을 보내지 않고 바로 실패시킵니다. 호출하는 쪽의 스레드와 연결이 기다림에 묶이지 않고, 장애 난 쪽은 회복할 시간을 얻습니다. 대기 시간이 지나면 시험 호출 몇 개로 회복을 확인하고 회로를 닫습니다.",
  tags: ["Resilience4j", "TypeScript", "Go", "Spring Boot"],
  loadGuide: () => import("@/entities/pattern/catalog/circuit-breaker/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/circuit-breaker/CircuitBreakerDemo").then(
      (m) => m.CircuitBreakerDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/circuit-breaker/CircuitBreakerStory").then(
      (m) => m.CircuitBreakerStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/circuit-breaker/CircuitBreakerThumbnail").then(
      (m) => m.CircuitBreakerThumbnail,
    ),
  sources: [
    {
      fileName: "circuitBreaker.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/circuit-breaker/circuitBreaker.ts?raw"),
    },
    {
      fileName: "circuit_breaker.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/circuit-breaker/circuit_breaker.go?raw"),
    },
    {
      fileName: "application.yml",
      role: "Resilience4j (Spring Boot)",
      language: "config",
      load: () => import("@/snippets/circuit-breaker/application.yml?raw"),
    },
  ],
};
