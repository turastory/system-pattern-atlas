import type { Pattern } from "@/entities/pattern/model/pattern";

export const healthCheckPattern: Pattern = {
  slug: "health-check",
  name: "Health Check",
  nameKo: "헬스 체크",
  aliases: [
    "health endpoint monitoring",
    "active health check",
    "deep health check",
    "shallow health check",
    "/healthz",
    "unhealthy_threshold",
    "healthy_panic_threshold",
    "fail open",
    "헬스체크",
    "상태 확인",
    "깊은 헬스 체크",
  ],
  kind: "pattern",
  category: "health",
  summary: "엔드포인트로 상태를 물어 트래픽을 보낼지 정합니다",
  description:
    "로드 밸런서나 플랫폼이 정해진 간격으로 인스턴스의 엔드포인트를 묻고, 연속으로 실패한 인스턴스를 요청 대상에서 뺍니다. 연속 실패 수를 낮추면 빨리 빼지만 잠깐 느린 인스턴스도 빠졌다 돌아오기를 되풀이합니다. 의존성까지 확인하는 깊은 헬스 체크는 처리할 수 없는 인스턴스를 빼지만, 공유 의존성이 멈추면 모든 인스턴스를 함께 뺍니다. Envoy, ALB, NLB는 모두 실패하면 모두에게 보내는 fail open을 둡니다. Envoy 1.36.4 앞에서 기록한 실행을 장면으로 보여 줍니다.",
  tags: ["Envoy", "AWS ALB", "Azure", "Kubernetes", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/health-check/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/health-check/HealthCheckStory").then(
      (m) => m.HealthCheckStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/health-check/HealthCheckThumbnail").then(
      (m) => m.HealthCheckThumbnail,
    ),
  sources: [
    {
      fileName: "healthCheck.ts",
      role: "TypeScript (Envoy's health check rules and panic threshold)",
      language: "typescript",
      load: () => import("@/snippets/health-check/healthCheck.ts?raw"),
    },
    {
      fileName: "healthcheck.go",
      role: "Go (live and deep health endpoints)",
      language: "go",
      load: () => import("@/snippets/health-check/healthcheck.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy cluster config",
      language: "config",
      load: () => import("@/snippets/health-check/envoy.yaml?raw"),
    },
  ],
};
