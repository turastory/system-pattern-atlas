import type { Pattern } from "@/entities/pattern/model/pattern";

export const podDisruptionBudgetPattern: Pattern = {
  slug: "pod-disruption-budget",
  name: "Pod Disruption Budget",
  nameKo: "파드 중단 예산",
  aliases: [
    "PDB",
    "PodDisruptionBudget",
    "voluntary disruption",
    "Eviction API",
    "kubectl drain",
    "minAvailable",
    "maxUnavailable",
    "unhealthyPodEvictionPolicy",
    "자발적 중단",
    "축출",
  ],
  kind: "concept",
  category: "container",
  summary: "노드 드레인 같은 자발적 중단 때 동시에 내려갈 수 있는 파드 수를 제한합니다",
  description:
    "애플리케이션이 자발적 중단으로 동시에 잃어도 되는 파드 수를 적어 두는 Kubernetes 객체입니다. minAvailable이나 maxUnavailable 중 하나를 정하면, 디스럽션 컨트롤러가 준비된 파드 수에서 지켜야 할 수를 빼 disruptionsAllowed로 적습니다. kubectl drain처럼 축출 API를 부르는 도구는 이 값이 0이면 429를 받고 다시 시도합니다. 파드를 직접 지우거나 노드가 죽는 일은 막지 못하고, 예산을 0으로 정하면 드레인이 끝나지 않습니다.",
  tags: ["Kubernetes", "k3s", "kubectl drain", "GKE", "Amazon EKS", "Go", "TypeScript", "PDB YAML"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/pod-disruption-budget/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/pod-disruption-budget/PodDisruptionBudgetStory").then(
      (m) => m.PodDisruptionBudgetStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/pod-disruption-budget/PodDisruptionBudgetThumbnail").then(
      (m) => m.PodDisruptionBudgetThumbnail,
    ),
  sources: [
    {
      fileName: "budget.ts",
      role: "TypeScript (desiredHealthy and disruptionsAllowed as the disruption controller computes them, and the Eviction API's 201 or 429; the recorded runs checked every PDB status they saw against it)",
      language: "typescript",
      load: () => import("@/snippets/pod-disruption-budget/budget.ts?raw"),
    },
    {
      fileName: "eviction.go",
      role: "Go (evict Pods through the Eviction API and retry each 429, the way kubectl drain does)",
      language: "go",
      load: () => import("@/snippets/pod-disruption-budget/eviction.go?raw"),
    },
    {
      fileName: "pdb.yaml",
      role: "PodDisruptionBudget the recorded runs applied on k3s v1.34.2 (maxUnavailable 1, unhealthyPodEvictionPolicy AlwaysAllow), checked with kubeconform and a server dry run",
      language: "config",
      load: () => import("@/snippets/pod-disruption-budget/pdb.yaml?raw"),
    },
  ],
};
