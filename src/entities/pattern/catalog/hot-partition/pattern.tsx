import type { Pattern } from "@/entities/pattern/model/pattern";

export const hotPartitionPattern: Pattern = {
  slug: "hot-partition",
  name: "Hot Partition",
  nameKo: "핫 파티션",
  aliases: [
    "hot key",
    "hot shard",
    "hotspot",
    "핫 키",
    "핫스팟",
    "write sharding",
    "쓰기 샤딩",
    "adaptive capacity",
    "적응형 용량",
  ],
  kind: "failure",
  category: "resource",
  summary: "요청이 특정 키나 파티션에 몰려 그 파티션만 한도를 넘습니다",
  description:
    "분산 저장소는 키로 데이터를 파티션에 나누고, 파티션마다 처리 한도를 둡니다. 인기 키 하나나 타임스탬프처럼 계속 커지는 키에 요청이 몰리면 그 파티션만 한도를 넘어 요청이 거절되거나 밀립니다. 나머지 파티션은 놀고 있어 테이블 전체로는 용량이 남습니다. 같은 노드에 있는 다른 키도 함께 느려집니다.",
  tags: ["DynamoDB", "Redis Cluster", "Prometheus", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/hot-partition/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/hot-partition/HotPartitionStory").then(
      (m) => m.HotPartitionStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/hot-partition/HotPartitionThumbnail").then(
      (m) => m.HotPartitionThumbnail,
    ),
  sources: [
    {
      fileName: "partition.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/hot-partition/partition.ts?raw"),
    },
    {
      fileName: "partition.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/hot-partition/partition.go?raw"),
    },
    {
      fileName: "prometheus-rules.yml",
      role: "Prometheus rules",
      language: "config",
      load: () => import("@/snippets/hot-partition/prometheus-rules.yml?raw"),
    },
  ],
};
