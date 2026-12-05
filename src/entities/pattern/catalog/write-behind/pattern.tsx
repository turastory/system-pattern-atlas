import type { Pattern } from "@/entities/pattern/model/pattern";

export const writeBehindPattern: Pattern = {
  slug: "write-behind",
  name: "Write-Behind Cache",
  nameKo: "라이트 비하인드",
  aliases: ["write-back", "write behind", "라이트 백", "쓰기 지연 반영", "write coalescing"],
  kind: "pattern",
  category: "caching",
  summary: "쓰기를 캐시에 먼저 하고 DB에는 나중에 모아 반영합니다",
  description:
    "쓰기를 캐시에 하고 바로 응답한 뒤, DB에는 큐에 쌓인 쓰기를 나중에 모아 반영하는 패턴입니다. 쓰기는 DB를 기다리지 않고, 플러시 사이에 같은 키를 여러 번 바꾸면 마지막 값만 한 번 씁니다. 그 대신 DB가 캐시보다 늦고, 큐가 프로세스 메모리에만 있으면 플러시 전에 죽을 때 응답한 쓰기를 잃습니다. 큐를 캐시와 같은 트랜잭션으로 내구성 있는 곳에 두면 재시작 뒤 이어서 반영할 수 있습니다.",
  tags: ["Redis", "PostgreSQL", "Redis Streams", "TypeScript", "Go", "SQL"],
  loadGuide: () => import("@/entities/pattern/catalog/write-behind/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/write-behind/WriteBehindStory").then(
      (m) => m.WriteBehindStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/write-behind/WriteBehindThumbnail").then(
      (m) => m.WriteBehindThumbnail,
    ),
  sources: [
    {
      fileName: "writeBehind.ts",
      role: "TypeScript (in-memory buffer and Redis stream queue; the recorded runs' app)",
      language: "typescript",
      load: () => import("@/snippets/write-behind/writeBehind.ts?raw"),
    },
    {
      fileName: "write_behind.go",
      role: "Go (a coalescing buffer flushed on a ticker, with requeue on failure)",
      language: "go",
      load: () => import("@/snippets/write-behind/write_behind.go?raw"),
    },
    {
      fileName: "write_behind.sql",
      role: "PostgreSQL 17 table and the batch upsert the recorded runs executed",
      language: "config",
      load: () => import("@/snippets/write-behind/write_behind.sql?raw"),
    },
  ],
};
