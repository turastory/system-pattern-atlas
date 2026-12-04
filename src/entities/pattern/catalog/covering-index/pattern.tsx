import type { Pattern } from "@/entities/pattern/model/pattern";

export const coveringIndexPattern: Pattern = {
  slug: "covering-index",
  name: "Covering Index",
  nameKo: "커버링 인덱스",
  aliases: [
    "index-only scan",
    "Index Only Scan",
    "Using index",
    "INCLUDE",
    "included columns",
    "visibility map",
    "Heap Fetches",
    "인덱스 온리 스캔",
  ],
  kind: "concept",
  category: "index",
  summary: "조회에 필요한 컬럼이 모두 인덱스에 있어 테이블을 읽지 않습니다",
  description:
    "쿼리가 읽는 컬럼을 모두 담아, 테이블을 읽지 않고 인덱스만으로 답하게 만든 인덱스입니다. PostgreSQL은 INCLUDE로 검색 키가 아닌 컬럼을 잎에 더하고 이를 Index Only Scan으로 실행하며, MySQL은 EXPLAIN에 Using index로 표시합니다. 행마다 테이블을 다시 읽는 비용은 사라지지만 인덱스가 커지고 쓰기 비용이 늘어납니다. PostgreSQL은 visibility map에서 all-visible로 표시된 페이지만 힙을 건너뛰므로 VACUUM이 쓰기를 따라가야 하고, InnoDB도 최근에 바뀐 보조 인덱스 레코드는 클러스터드 인덱스에서 다시 찾습니다.",
  tags: ["PostgreSQL", "MySQL", "InnoDB", "SQL Server", "SQL", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/covering-index/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/covering-index/CoveringIndexStory").then(
      (m) => m.CoveringIndexStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/covering-index/CoveringIndexThumbnail").then(
      (m) => m.CoveringIndexThumbnail,
    ),
  sources: [
    {
      fileName: "coveringCheck.ts",
      role: "TypeScript (EXPLAIN check)",
      language: "typescript",
      load: () => import("@/snippets/covering-index/coveringCheck.ts?raw"),
    },
    {
      fileName: "covering_check.go",
      role: "Go (EXPLAIN check)",
      language: "go",
      load: () => import("@/snippets/covering-index/covering_check.go?raw"),
    },
    {
      fileName: "orders.sql",
      role: "PostgreSQL 17 (CREATE INDEX ... INCLUDE)",
      language: "config",
      load: () => import("@/snippets/covering-index/orders.sql?raw"),
    },
  ],
};
