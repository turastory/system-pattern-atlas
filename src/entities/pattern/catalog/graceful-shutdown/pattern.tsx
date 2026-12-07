import type { Pattern } from "@/entities/pattern/model/pattern";

export const gracefulShutdownPattern: Pattern = {
  slug: "graceful-shutdown",
  name: "Graceful Shutdown",
  nameKo: "정상 종료",
  aliases: [
    "SIGTERM",
    "drain",
    "preStop",
    "connection draining",
    "terminationGracePeriodSeconds",
    "http.Server.Shutdown",
    "드레인",
    "우아한 종료",
  ],
  kind: "pattern",
  category: "container",
  summary: "종료 신호를 받으면 새 요청을 끊고 처리 중인 요청을 마친 뒤 내려갑니다",
  description:
    "종료 신호를 받은 서버가 새 요청은 그만 받고, 이미 받은 요청을 마친 뒤 내려가는 방식입니다. Kubernetes는 파드를 지울 때 preStop 훅을 실행하고 TERM 신호를 보내며, 유예 시간(terminationGracePeriodSeconds, 기본 30초)이 지나면 KILL을 보냅니다. 같은 때에 파드를 EndpointSlice에서 빼기 시작하므로, 서버는 엔드포인트에서 빠질 때까지 계속 응답하고, 유지 중인 연결에는 Connection: close로 닫으라고 알린 뒤, 처리 중인 요청을 유예 시간 안에 끝내야 합니다.",
  tags: ["Kubernetes", "k3s", "Go net/http", "Node.js", "AWS ALB", "nginx", "Deployment YAML"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/graceful-shutdown/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/graceful-shutdown/GracefulShutdownStory").then(
      (m) => m.GracefulShutdownStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/graceful-shutdown/GracefulShutdownThumbnail").then(
      (m) => m.GracefulShutdownThumbnail,
    ),
  sources: [
    {
      fileName: "shutdown.ts",
      role: "TypeScript (Node.js http: fail readiness, then server.close with Connection: close and a drain timeout; shutdownBudget checks preStop and the drain against terminationGracePeriodSeconds, and the recorded runs checked theirs with it)",
      language: "typescript",
      load: () => import("@/snippets/graceful-shutdown/shutdown.ts?raw"),
    },
    {
      fileName: "shutdown.go",
      role: "Go (the drain every Pod in the recorded runs ran: http.Server.Shutdown bounded by a timeout, readiness failing from the signal on)",
      language: "go",
      load: () => import("@/snippets/graceful-shutdown/shutdown.go?raw"),
    },
    {
      fileName: "deployment.yaml",
      role: "Kubernetes Deployment the recorded runs applied on k3s v1.34.2 (preStop sleep 5 s, terminationGracePeriodSeconds 30, readiness probe), checked with kubeconform",
      language: "config",
      load: () => import("@/snippets/graceful-shutdown/deployment.yaml?raw"),
    },
  ],
};
