import type { Pattern } from "@/entities/pattern/model/pattern";

export const shuffleShardingPattern: Pattern = {
  slug: "shuffle-sharding",
  name: "Shuffle Sharding",
  nameKo: "셔플 샤딩",
  aliases: [
    "셔플 샤드",
    "shuffle shard",
    "가상 샤드",
    "virtual shard",
    "Route 53 Infima",
    "tenant shard size",
    "ingestion_tenant_shard_size",
    "max_queriers_per_tenant",
    "handSize",
    "blast radius",
    "피해 범위",
  ],
  kind: "pattern",
  category: "isolation",
  summary:
    "고객마다 작업자 조합을 무작위로 달리 배정해 한 고객의 장애가 다른 고객에게 번지는 범위를 줄입니다",
  description:
    "고객마다 작업자 전체나 고정된 샤드 대신, 따로 고른 작은 작업자 조합(셔플 샤드)을 줍니다. 한 고객의 요청이 자기 조합의 작업자를 멈추게 해도 같은 조합을 가진 고객은 드뭅니다. 일부만 겹친 고객은 클라이언트가 패의 다른 작업자로 재시도해 응답을 받습니다.",
  tags: ["Route 53", "Grafana Mimir", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/shuffle-sharding/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/shuffle-sharding/ShuffleShardingStory").then(
      (m) => m.ShuffleShardingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/shuffle-sharding/ShuffleShardingThumbnail").then(
      (m) => m.ShuffleShardingThumbnail,
    ),
  sources: [
    {
      fileName: "shuffleShard.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/shuffle-sharding/shuffleShard.ts?raw"),
    },
    {
      fileName: "shuffle_shard.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/shuffle-sharding/shuffle_shard.go?raw"),
    },
    {
      fileName: "mimir.yaml",
      role: "Grafana Mimir",
      language: "config",
      load: () => import("@/snippets/shuffle-sharding/mimir.yaml?raw"),
    },
  ],
};
