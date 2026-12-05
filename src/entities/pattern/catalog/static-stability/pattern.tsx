import type { Pattern } from "@/entities/pattern/model/pattern";

export const staticStabilityPattern: Pattern = {
  slug: "static-stability",
  name: "Static Stability",
  nameKo: "정적 안정성",
  aliases: [
    "statically stable",
    "pre-provisioning",
    "overprovisioning",
    "control plane",
    "data plane",
    "last known good",
    "N+1",
    "사전 프로비저닝",
    "제어 영역",
    "데이터 영역",
    "마지막 상태 유지",
  ],
  kind: "pattern",
  category: "redundancy",
  summary:
    "장애가 나도 설정을 바꾸거나 새 자원을 만들지 않고 미리 갖춘 용량과 마지막 상태로 계속 동작합니다",
  description:
    "장애가 났을 때 새 인스턴스를 띄우거나 설정을 바꾸지 않아도 계속 동작하도록 미리 준비해 두는 설계입니다. 잃은 용량을 장애 뒤에 다시 만들면 그동안 남은 용량이 부족하고, 다시 만드는 일은 장애 중에 함께 망가질 수 있는 제어 영역에 기댑니다. 그래서 데이터 영역은 마지막으로 받은 상태로 계속 일하고, 한 영역을 잃어도 남은 영역이 부하를 감당할 용량을 미리 둡니다. 세 영역이면 50%를 더 둡니다. 장면은 k3s 위에서 세 영역을 흉내 낸 로컬 실행 기록과 용량 계산입니다.",
  tags: ["AWS", "Kubernetes", "k3s", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/static-stability/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/static-stability/StaticStabilityStory").then(
      (m) => m.StaticStabilityStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/static-stability/StaticStabilityThumbnail").then(
      (m) => m.StaticStabilityThumbnail,
    ),
  sources: [
    {
      fileName: "capacity.ts",
      role: "TypeScript (replicas that survive the loss of a zone)",
      language: "typescript",
      load: () => import("@/snippets/static-stability/capacity.ts?raw"),
    },
    {
      fileName: "lastknown.go",
      role: "Go (a data plane that keeps its last known configuration)",
      language: "go",
      load: () => import("@/snippets/static-stability/lastknown.go?raw"),
    },
    {
      fileName: "deployment.yaml",
      role: "Kubernetes Deployment pre-provisioned for a zone loss",
      language: "config",
      load: () => import("@/snippets/static-stability/deployment.yaml?raw"),
    },
  ],
};
