import type { Pattern } from "@/entities/pattern/model/pattern";

export const shardingPattern: Pattern = {
  slug: "sharding",
  name: "Sharding",
  nameKo: "샤딩",
  aliases: [
    "horizontal partitioning",
    "수평 분할",
    "shard key",
    "샤드 키",
    "scatter-gather",
    "resharding",
    "logical shards",
    "postgres_fdw",
  ],
  kind: "pattern",
  category: "partitioning",
  summary: "샤드 키로 행을 여러 DB에 나눠 저장해 쓰기와 데이터를 함께 나눕니다",
  description:
    "같은 스키마의 DB 여러 대에 행을 나눠 담고, 행마다 어느 DB에 둘지를 샤드 키로 정하는 패턴입니다. 범위로 나누면 범위 조회가 한 샤드에서 끝나지만 계속 커지는 키는 마지막 샤드에 쓰기가 몰리고, 해시로 나누면 고르게 흩어지는 대신 범위 조회와 샤드 키 없는 조회가 모든 샤드에 갑니다. hash mod N은 샤드를 늘릴 때 대부분의 행을 옮겨야 해서, 일관 해싱이나 고정 개수의 논리 샤드로 옮길 양을 줄입니다. 샤드를 넘는 트랜잭션과 조인은 비싸서 대부분의 요청이 샤드 키 하나로 끝나야 합니다.",
  tags: ["PostgreSQL", "postgres_fdw", "MongoDB", "Notion", "TypeScript", "Go", "SQL"],
  loadGuide: () => import("@/entities/pattern/catalog/sharding/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/sharding/ShardingStory").then((m) => m.ShardingStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/sharding/ShardingThumbnail").then(
      (m) => m.ShardingThumbnail,
    ),
  sources: [
    {
      fileName: "router.ts",
      role: "TypeScript (range, hash and logical-shard routers with scatter-gather; the recorded runs)",
      language: "typescript",
      load: () => import("@/snippets/sharding/router.ts?raw"),
    },
    {
      fileName: "router.go",
      role: "Go (picking a shard and fanning a query out to every shard with a context)",
      language: "go",
      load: () => import("@/snippets/sharding/router.go?raw"),
    },
    {
      fileName: "sharding.sql",
      role: "PostgreSQL 17 SQL the recorded runs ran with psql (hash partitions as postgres_fdw foreign tables)",
      language: "config",
      load: () => import("@/snippets/sharding/sharding.sql?raw"),
    },
  ],
};
