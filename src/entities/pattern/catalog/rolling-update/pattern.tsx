import type { Pattern } from "@/entities/pattern/model/pattern";

export const rollingUpdatePattern: Pattern = {
  slug: "rolling-update",
  name: "Rolling Update",
  nameKo: "롤링 업데이트",
  aliases: ["rolling deployment", "rolling upgrade", "롤링 배포", "maxSurge", "maxUnavailable"],
  kind: "pattern",
  category: "deploy-strategy",
  summary: "인스턴스를 몇 개씩 차례로 새 버전으로 바꿉니다",
  description:
    "같은 자리에서 인스턴스를 몇 개씩 새 버전으로 바꿔 나가는 배포 방식입니다. Kubernetes Deployment의 기본 전략이며, maxSurge는 replicas보다 더 띄울 수 있는 파드 수를, maxUnavailable은 동시에 빠져도 되는 파드 수를 정합니다. 새 파드는 레디니스 프로브를 통과해야 트래픽을 받고, 옛 파드는 Service에서 빠지는 동안에도 들어오는 요청을 마치고 내려가야 합니다. 바꾸는 동안 옛 버전과 새 버전이 함께 요청을 받으므로 두 버전이 서로의 데이터와 API를 읽을 수 있어야 합니다.",
  tags: ["Kubernetes", "k3s", "Amazon ECS", "Nomad", "Go", "TypeScript", "Deployment YAML"],
  loadGuide: () => import("@/entities/pattern/catalog/rolling-update/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/rolling-update/RollingUpdateStory").then(
      (m) => m.RollingUpdateStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/rolling-update/RollingUpdateThumbnail").then(
      (m) => m.RollingUpdateThumbnail,
    ),
  sources: [
    {
      fileName: "rolling.ts",
      role: "TypeScript (maxSurge and maxUnavailable as Kubernetes resolves them, and the rounds of a rollout; the recorded runs checked every rollout against rolloutBounds)",
      language: "typescript",
      load: () => import("@/snippets/rolling-update/rolling.ts?raw"),
    },
    {
      fileName: "server.go",
      role: "Go (the app every Pod ran: readiness after warm-up, a fixed number of slots, and a drain with http.Server.Shutdown)",
      language: "go",
      load: () => import("@/snippets/rolling-update/server.go?raw"),
    },
    {
      fileName: "deployment.yaml",
      role: "Kubernetes Deployment the recorded runs applied on k3s v1.34.2 (maxSurge 1, maxUnavailable 0, readiness probe, preStop sleep), checked with kubeconform",
      language: "config",
      load: () => import("@/snippets/rolling-update/deployment.yaml?raw"),
    },
  ],
};
