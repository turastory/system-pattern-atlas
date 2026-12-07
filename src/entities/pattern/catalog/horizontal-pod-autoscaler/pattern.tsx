import type { Pattern } from "@/entities/pattern/model/pattern";

export const horizontalPodAutoscalerPattern: Pattern = {
  slug: "horizontal-pod-autoscaler",
  name: "Horizontal Pod Autoscaler",
  nameKo: "수평 파드 오토스케일러",
  aliases: [
    "HPA",
    "HorizontalPodAutoscaler",
    "autoscaling",
    "averageUtilization",
    "stabilizationWindowSeconds",
    "metrics-server",
    "오토스케일링",
    "자동 확장",
  ],
  kind: "concept",
  category: "container",
  summary: "파드의 CPU 사용률 같은 지표를 보고 파드 수를 늘리고 줄입니다",
  description:
    "Kubernetes 컨트롤러가 기본 15초마다 지표를 읽어 Deployment 같은 워크로드의 복제본 수를 바꿉니다. CPU 사용률은 파드의 CPU 요청값 대비 사용량이고, 원하는 복제본 수는 ceil(현재 복제본 수 × 현재 값 / 목표 값)입니다. 비율이 목표의 10% 안이면 바꾸지 않고, 줄일 때는 기본 300초 동안의 가장 높은 권고를 따릅니다. 지표가 오르고 새 파드가 준비될 때까지 걸리는 시간 동안에는 기존 파드가 부하를 받습니다.",
  tags: ["Kubernetes", "k3s", "metrics-server", "GKE", "KEDA", "Go", "TypeScript", "HPA YAML"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/horizontal-pod-autoscaler/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/horizontal-pod-autoscaler/HorizontalPodAutoscalerStory").then(
      (m) => m.HorizontalPodAutoscalerStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/horizontal-pod-autoscaler/HorizontalPodAutoscalerThumbnail").then(
      (m) => m.HorizontalPodAutoscalerThumbnail,
    ),
  sources: [
    {
      fileName: "replicas.ts",
      role: "TypeScript (utilization over requests, the replica formula with its tolerance, the default scale-up limit and the scale-down stabilization window; the recorded runs checked each scale-up against it)",
      language: "typescript",
      load: () => import("@/snippets/horizontal-pod-autoscaler/replicas.ts?raw"),
    },
    {
      fileName: "replicas.go",
      role: "Go (the controller's replica calculation, with Pods that are not Ready or have no metric yet counted pessimistically)",
      language: "go",
      load: () => import("@/snippets/horizontal-pod-autoscaler/replicas.go?raw"),
    },
    {
      fileName: "hpa.yaml",
      role: "HorizontalPodAutoscaler the recorded runs applied on k3s v1.34.2 (50% of the CPU request, 1 to 8 replicas, scale-down window 60 s), checked with kubeconform and a server dry run",
      language: "config",
      load: () => import("@/snippets/horizontal-pod-autoscaler/hpa.yaml?raw"),
    },
  ],
};
