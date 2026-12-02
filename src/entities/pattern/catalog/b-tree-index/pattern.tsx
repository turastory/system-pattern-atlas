import type { Pattern } from "@/entities/pattern/model/pattern";

export const bTreeIndexPattern: Pattern = {
  slug: "b-tree-index",
  name: "B-Tree Index",
  nameKo: "B-트리 인덱스",
  aliases: [
    "B+Tree",
    "B+-tree",
    "btree",
    "B-tree",
    "인덱스",
    "index scan",
    "Index Only Scan",
    "composite index",
    "복합 인덱스",
    "leftmost prefix",
    "skip scan",
    "page split",
    "fillfactor",
    "secondary index",
    "보조 인덱스",
  ],
  kind: "concept",
  category: "index",
  summary: "정렬된 키를 균형 트리로 두어 등호와 범위 조회를 로그 시간에 찾습니다",
  description:
    "키를 정렬해 잎 페이지에 두고, 위쪽 페이지는 어느 잎으로 갈지만 알려 주는 균형 트리입니다. 한 번 찾는 데 트리 높이만큼의 페이지를 읽고, 범위와 정렬은 이웃 잎을 따라 읽습니다. 복합 인덱스는 앞 컬럼부터 정렬되므로 앞 컬럼 조건이 있어야 읽을 구간을 좁힙니다. PostgreSQL 인덱스는 테이블(힙)의 행 위치를 가리키고, MySQL InnoDB는 테이블 자체가 기본 키 B-tree이며 보조 인덱스는 기본 키를 가리킵니다. 인덱스마다 쓰기 비용이 늘어납니다.",
  tags: ["PostgreSQL", "MySQL", "InnoDB", "SQL", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/b-tree-index/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/b-tree-index/BTreeIndexDemo").then((m) => m.BTreeIndexDemo),
  loadStory: () =>
    import("@/entities/pattern/catalog/b-tree-index/BTreeIndexStory").then(
      (m) => m.BTreeIndexStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/b-tree-index/BTreeIndexThumbnail").then(
      (m) => m.BTreeIndexThumbnail,
    ),
  sources: [
    {
      fileName: "bTree.ts",
      role: "TypeScript (B+Tree)",
      language: "typescript",
      load: () => import("@/snippets/b-tree-index/bTree.ts?raw"),
    },
    {
      fileName: "btree.go",
      role: "Go (B+Tree)",
      language: "go",
      load: () => import("@/snippets/b-tree-index/btree.go?raw"),
    },
    {
      fileName: "indexes.sql",
      role: "PostgreSQL and MySQL (CREATE INDEX)",
      language: "config",
      load: () => import("@/snippets/b-tree-index/indexes.sql?raw"),
    },
  ],
};
