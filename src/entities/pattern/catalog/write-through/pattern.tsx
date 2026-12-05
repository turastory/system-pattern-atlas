import type { Pattern } from "@/entities/pattern/model/pattern";

export const writeThroughPattern: Pattern = {
  slug: "write-through",
  name: "Write-Through Cache",
  nameKo: "라이트 스루",
  aliases: ["write through", "라이트 스루 캐시", "동기 쓰기 캐시", "DAX", "MapStore"],
  kind: "pattern",
  category: "caching",
  summary: "쓰기를 캐시와 DB에 함께 반영합니다",
  description:
    "DB에 쓸 때마다 같은 요청 안에서 캐시도 갱신하는 패턴입니다. DB를 먼저 쓰고 캐시를 나중에 써서, 캐시가 DB에 없는 값을 갖지 않게 합니다. 쓴 직후의 읽기가 캐시에서 새 값을 보는 대신, 쓰기마다 두 곳을 거치는 지연이 붙습니다. DB 커밋 뒤 캐시 쓰기만 실패하거나 다른 경로가 DB를 바꾸면 캐시에 옛 값이 남으므로, 실패한 키를 지우고 TTL로 옛 값의 수명을 묶습니다.",
  tags: ["Redis", "PostgreSQL", "DAX", "TypeScript", "Go", "SQL"],
  loadGuide: () => import("@/entities/pattern/catalog/write-through/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/write-through/WriteThroughStory").then(
      (m) => m.WriteThroughStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/write-through/WriteThroughThumbnail").then(
      (m) => m.WriteThroughThumbnail,
    ),
  sources: [
    {
      fileName: "writeThrough.ts",
      role: "TypeScript (database first, then the cache; delete on failure; the recorded runs' app)",
      language: "typescript",
      load: () => import("@/snippets/write-through/writeThrough.ts?raw"),
    },
    {
      fileName: "write_through.go",
      role: "Go (the same write and read path over any database and cache client)",
      language: "go",
      load: () => import("@/snippets/write-through/write_through.go?raw"),
    },
    {
      fileName: "write_through.sql",
      role: "PostgreSQL 17 table, upsert and read the recorded runs executed",
      language: "config",
      load: () => import("@/snippets/write-through/write_through.sql?raw"),
    },
  ],
};
