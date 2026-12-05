import type { Pattern } from "@/entities/pattern/model/pattern";

export const leaderElectionPattern: Pattern = {
  slug: "leader-election",
  name: "Leader Election",
  nameKo: "리더 선출",
  aliases: [
    "리더 선거",
    "primary election",
    "master election",
    "etcd election",
    "Campaign",
    "Resign",
    "client-go leaderelection",
    "Kubernetes Lease",
    "leader-elect",
  ],
  kind: "pattern",
  category: "consensus",
  summary: "여러 노드 중 하나를 리더로 정해 조정을 맡깁니다",
  description:
    "같은 코드를 실행하는 여러 인스턴스 중 하나만 리더로 정해 조정 작업을 맡기는 패턴입니다. 가장 단순한 방법은 조정 서비스에서 키를 먼저 만든 쪽을 리더로 삼는 것입니다. 리더가 죽어도 자리가 비도록 키에 만료되는 리스를 붙이면, 다음 후보는 리스가 끝날 때까지 기다린 뒤 이어받습니다. 그동안은 리더가 없습니다. 스스로 물러나는 리더는 자리를 바로 넘길 수 있습니다. 멈췄다 돌아온 리더는 자기가 아직 리더인지 다시 확인해야 하고, 쓰기는 저장소의 펜싱 검사로 막아야 합니다.",
  tags: ["etcd", "Kubernetes", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/leader-election/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/leader-election/LeaderElectionStory").then(
      (m) => m.LeaderElectionStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/leader-election/LeaderElectionThumbnail").then(
      (m) => m.LeaderElectionThumbnail,
    ),
  sources: [
    {
      fileName: "elector.ts",
      role: "TypeScript (elector on a compare-and-swap lease record)",
      language: "typescript",
      load: () => import("@/snippets/leader-election/elector.ts?raw"),
    },
    {
      fileName: "elector.go",
      role: "Go (elector on a compare-and-swap lease record)",
      language: "go",
      load: () => import("@/snippets/leader-election/elector.go?raw"),
    },
    {
      fileName: "elector-rbac.yaml",
      role: "Kubernetes RBAC for a Lease-based elector",
      language: "config",
      load: () => import("@/snippets/leader-election/elector-rbac.yaml?raw"),
    },
  ],
};
