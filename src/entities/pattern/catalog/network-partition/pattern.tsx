import type { Pattern } from "@/entities/pattern/model/pattern";

export const networkPartitionPattern: Pattern = {
  slug: "network-partition",
  name: "Network Partition",
  nameKo: "네트워크 파티션",
  aliases: [
    "partition",
    "netsplit",
    "네트워크 분할",
    "partial partition",
    "부분 분할",
    "simplex partition",
    "단방향 분할",
    "pre-vote",
    "CheckQuorum",
  ],
  kind: "failure",
  category: "partial",
  summary: "네트워크 장애로 노드들이 서로 통신하지 못하는 무리로 갈라집니다",
  description:
    "노드들이 서로 통신하지 못하는 무리로 갈라지는 장애입니다. 클라이언트와 노드에게 분할은 타임아웃으로 보여, 끊긴 노드와 멈춘 노드와 느린 노드를 구별하기 어렵습니다. 연결이 모두 끊기기도 하지만 일부 연결만 끊기거나 한 방향만 끊기기도 해서, 노드마다 클러스터를 다르게 봅니다. 과반 쿼럼을 쓰는 etcd 같은 시스템은 과반 쪽만 쓰기를 받고 소수 쪽은 거절하거나 옛 값을 줍니다. 리더 선출과 자동 장애 조치가 분할에 가장 취약하고, 대표적인 결과가 스플릿 브레인입니다.",
  tags: ["etcd", "Raft", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/network-partition/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/network-partition/NetworkPartitionStory").then(
      (m) => m.NetworkPartitionStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/network-partition/NetworkPartitionThumbnail").then(
      (m) => m.NetworkPartitionThumbnail,
    ),
  sources: [
    {
      fileName: "partition.ts",
      role: "TypeScript (quorum and timeout outcomes)",
      language: "typescript",
      load: () => import("@/snippets/network-partition/partition.ts?raw"),
    },
    {
      fileName: "partition.go",
      role: "Go (quorum and timeout outcomes)",
      language: "go",
      load: () => import("@/snippets/network-partition/partition.go?raw"),
    },
    {
      fileName: "etcd.conf.yml",
      role: "etcd 3.6 member config",
      language: "config",
      load: () => import("@/snippets/network-partition/etcd.conf.yml?raw"),
    },
  ],
};
