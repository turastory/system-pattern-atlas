import type { Pattern } from "@/entities/pattern/model/pattern";

export const livenessReadinessPattern: Pattern = {
  slug: "liveness-readiness",
  name: "Liveness and Readiness Probes",
  nameKo: "라이브니스와 레디니스 프로브",
  aliases: [
    "liveness probe",
    "readiness probe",
    "startup probe",
    "livenessProbe",
    "readinessProbe",
    "startupProbe",
    "failureThreshold",
    "CrashLoopBackOff",
    "라이브니스 프로브",
    "레디니스 프로브",
    "스타트업 프로브",
  ],
  kind: "concept",
  category: "health",
  summary:
    "시작이 끝났는지, 재시작해야 하는지, 트래픽을 받을 수 있는지를 각각 다른 프로브로 가립니다",
  description:
    "Kubernetes의 kubelet은 컨테이너에 세 가지 프로브를 주기적으로 실행합니다. 라이브니스 프로브가 연속으로 실패하면 컨테이너를 재시작하고, 레디니스 프로브가 실패하면 재시작 없이 파드를 Service의 EndpointSlice에서 뺍니다. 스타트업 프로브는 시작이 느린 앱이 시작을 마칠 때까지 나머지 두 프로브를 미룹니다. 라이브니스 프로브가 외부 의존성을 확인하면 의존성 하나의 장애로 모든 레플리카가 재시작됩니다. k3s v1.34.2에서 기록한 실행을 장면으로 보여 줍니다.",
  tags: ["Kubernetes", "k3s", "Spring Boot", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/liveness-readiness/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/liveness-readiness/LivenessReadinessStory").then(
      (m) => m.LivenessReadinessStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/liveness-readiness/LivenessReadinessThumbnail").then(
      (m) => m.LivenessReadinessThumbnail,
    ),
  sources: [
    {
      fileName: "probes.ts",
      role: "TypeScript (what the kubelet does with each probe result)",
      language: "typescript",
      load: () => import("@/snippets/liveness-readiness/probes.ts?raw"),
    },
    {
      fileName: "probes.go",
      role: "Go (/startupz, /livez and /readyz handlers)",
      language: "go",
      load: () => import("@/snippets/liveness-readiness/probes.go?raw"),
    },
    {
      fileName: "deployment.yaml",
      role: "Kubernetes Deployment with three probes",
      language: "config",
      load: () => import("@/snippets/liveness-readiness/deployment.yaml?raw"),
    },
  ],
};
