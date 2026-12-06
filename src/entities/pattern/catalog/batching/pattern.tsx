import type { Pattern } from "@/entities/pattern/model/pattern";

export const batchingPattern: Pattern = {
  slug: "batching",
  name: "Batching",
  nameKo: "배칭",
  aliases: ["DataLoader", "bulk insert", "multi-row INSERT", "COPY", "linger.ms", "일괄 처리"],
  kind: "pattern",
  category: "query-perf",
  summary: "작은 요청을 모아 한 번에 처리해 왕복 비용을 줄입니다",
  description:
    "작은 요청 여러 개를 모아 요청 하나로 보내는 패턴입니다. 행마다 보내던 INSERT를 여러 행 INSERT나 PostgreSQL COPY로 묶고, 항목마다 보내던 조회를 DataLoader처럼 한 번의 IN 조회로 모읍니다. 왕복과 커밋 횟수를 줄이는 대신, 따로 들어오는 요청을 모으려면 배치 창만큼 기다려야 하고, 한 배치는 함께 성공하거나 함께 실패합니다.",
  tags: ["PostgreSQL", "COPY", "DataLoader", "Kafka", "TypeScript", "Go", "SQL"],
  loadGuide: () => import("@/entities/pattern/catalog/batching/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/batching/BatchingStory").then((m) => m.BatchingStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/batching/BatchingThumbnail").then(
      (m) => m.BatchingThumbnail,
    ),
  sources: [
    {
      fileName: "batcher.ts",
      role: "TypeScript (a DataLoader-style Batcher with maxBatchSize and maxWaitMs; the recorded read runs)",
      language: "typescript",
      load: () => import("@/snippets/batching/batcher.ts?raw"),
    },
    {
      fileName: "writer.go",
      role: "Go (a writer that sends rows as one multi-row INSERT per MaxRows or MaxWait)",
      language: "go",
      load: () => import("@/snippets/batching/writer.go?raw"),
    },
    {
      fileName: "load.sql",
      role: "PostgreSQL 17 SQL the recorded runs ran with psql (multi-row INSERT, one transaction, COPY ON_ERROR)",
      language: "config",
      load: () => import("@/snippets/batching/load.sql?raw"),
    },
  ],
};
