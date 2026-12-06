import type { Pattern } from "@/entities/pattern/model/pattern";

export const nPlusOnePattern: Pattern = {
  slug: "n-plus-one",
  name: "N+1 Query",
  nameKo: "N+1 쿼리",
  aliases: [
    "N+1 problem",
    "N+1 selects",
    "lazy loading",
    "지연 로딩",
    "eager loading",
    "includes",
    "select_related",
    "prefetch_related",
  ],
  kind: "antipattern",
  category: "query-perf",
  summary: "목록 한 번에 항목마다 쿼리를 하나씩 더 날립니다",
  description:
    "목록을 쿼리 하나로 불러온 뒤, 항목마다 연관 데이터를 쿼리 하나씩 더 보내는 안티패턴입니다. ORM의 지연 로딩이 루프 안에서 연관을 읽을 때 흔히 생기고, 코드에서는 속성을 읽는 것처럼 보입니다. 쿼리 하나는 빨라도 왕복이 항목 수만큼 쌓여 페이지 크기와 DB까지의 거리에 비례해 느려집니다. JOIN으로 함께 불러오거나(즉시 로딩), 필요한 키를 IN 쿼리 하나로 묻는(프리로드) 방법으로 쿼리 수를 항목 수와 떼어 냅니다.",
  tags: ["PostgreSQL", "pg_stat_statements", "Rails", "Django", "TypeScript", "Go", "SQL"],
  loadGuide: () => import("@/entities/pattern/catalog/n-plus-one/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/n-plus-one/NPlusOneStory").then((m) => m.NPlusOneStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/n-plus-one/NPlusOneThumbnail").then(
      (m) => m.NPlusOneThumbnail,
    ),
  sources: [
    {
      fileName: "postAuthors.ts",
      role: "TypeScript (lazy, JOIN and preload loading with a query counter; the recorded runs)",
      language: "typescript",
      load: () => import("@/snippets/n-plus-one/postAuthors.ts?raw"),
    },
    {
      fileName: "posts.go",
      role: "Go (posts and their authors in two queries with database/sql)",
      language: "go",
      load: () => import("@/snippets/n-plus-one/posts.go?raw"),
    },
    {
      fileName: "n-plus-one.sql",
      role: "PostgreSQL 17 SQL the recorded runs ran with psql (the three query shapes and pg_stat_statements)",
      language: "config",
      load: () => import("@/snippets/n-plus-one/n-plus-one.sql?raw"),
    },
  ],
};
