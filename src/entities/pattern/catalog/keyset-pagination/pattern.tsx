import type { Pattern } from "@/entities/pattern/model/pattern";

export const keysetPaginationPattern: Pattern = {
  slug: "keyset-pagination",
  name: "Keyset Pagination",
  nameKo: "키셋 페이지네이션",
  aliases: [
    "seek method",
    "cursor pagination",
    "cursor-based pagination",
    "no offset",
    "커서 페이지네이션",
    "starting_after",
    "next_cursor",
    "row value comparison",
  ],
  kind: "pattern",
  category: "query-perf",
  summary: "마지막으로 본 키 다음부터 WHERE로 이어 읽어 OFFSET처럼 앞 행을 버리며 세지 않습니다",
  description:
    "앞 페이지의 마지막 행 값을 WHERE 조건에 넣어 그다음 행부터 읽는 페이지네이션입니다. WHERE (created_at, id) < (마지막 created_at, 마지막 id) ORDER BY created_at DESC, id DESC LIMIT n처럼 씁니다. OFFSET은 건너뛴 행도 서버에서 읽고 버리므로 깊은 페이지일수록 느려지고, 페이지 사이에 행이 바뀌면 중복이나 누락이 생깁니다. 키셋은 정렬과 같은 순서의 인덱스에서 커서 다음 위치를 찾아 한 페이지만 읽습니다. 대신 순서가 유일하도록 id 같은 타이브레이커가 필요하고, 임의 페이지로 건너뛸 수 없습니다.",
  tags: ["PostgreSQL", "B-tree", "Slack API", "Stripe API", "TypeScript", "Go", "SQL"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/keyset-pagination/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/keyset-pagination/KeysetPaginationStory").then(
      (m) => m.KeysetPaginationStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/keyset-pagination/KeysetPaginationThumbnail").then(
      (m) => m.KeysetPaginationThumbnail,
    ),
  sources: [
    {
      fileName: "keyset.ts",
      role: "TypeScript (OFFSET and keyset pages with an opaque cursor; the recorded runs)",
      language: "typescript",
      load: () => import("@/snippets/keyset-pagination/keyset.ts?raw"),
    },
    {
      fileName: "keyset.go",
      role: "Go (keyset pages with database/sql)",
      language: "go",
      load: () => import("@/snippets/keyset-pagination/keyset.go?raw"),
    },
    {
      fileName: "keyset.sql",
      role: "PostgreSQL 17 SQL the recorded runs ran with psql (index, OFFSET and keyset plans)",
      language: "config",
      load: () => import("@/snippets/keyset-pagination/keyset.sql?raw"),
    },
  ],
};
