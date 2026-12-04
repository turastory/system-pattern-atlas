import type { Pattern } from "@/entities/pattern/model/pattern";

export const clusteredIndexPattern: Pattern = {
  slug: "clustered-index",
  name: "Clustered Index",
  nameKo: "클러스터드 인덱스",
  aliases: [
    "primary key index",
    "index-organized table",
    "clustered table",
    "GEN_CLUST_INDEX",
    "CLUSTER",
    "secondary index",
    "보조 인덱스",
    "기본 키 인덱스",
    "힙 테이블",
  ],
  kind: "concept",
  category: "index",
  summary: "테이블 행 자체를 기본 키 순서로 인덱스 잎에 저장합니다",
  description:
    "행 데이터를 인덱스의 잎 페이지에 키 순서로 두는 인덱스입니다. 행은 한 순서로만 저장될 수 있어 테이블마다 하나뿐입니다. MySQL InnoDB는 기본 키를 클러스터드 인덱스로 쓰고, 보조 인덱스 레코드는 기본 키를 담아 그 값으로 행을 다시 찾습니다. 그래서 기본 키가 길면 모든 보조 인덱스가 커지고, 무작위 키는 잎 페이지를 나눠 덜 채웁니다. PostgreSQL 테이블은 힙이고 모든 인덱스가 보조 인덱스이며, CLUSTER 명령은 테이블을 인덱스 순서로 한 번만 정렬합니다.",
  tags: ["MySQL", "InnoDB", "PostgreSQL", "SQL Server", "SQL", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/clustered-index/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/clustered-index/ClusteredIndexStory").then(
      (m) => m.ClusteredIndexStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/clustered-index/ClusteredIndexThumbnail").then(
      (m) => m.ClusteredIndexThumbnail,
    ),
  sources: [
    {
      fileName: "clusteredTable.ts",
      role: "TypeScript (heap and clustered layouts)",
      language: "typescript",
      load: () => import("@/snippets/clustered-index/clusteredTable.ts?raw"),
    },
    {
      fileName: "clustered_table.go",
      role: "Go (heap and clustered layouts)",
      language: "go",
      load: () => import("@/snippets/clustered-index/clustered_table.go?raw"),
    },
    {
      fileName: "orders.sql",
      role: "MySQL 8.4 InnoDB (CREATE TABLE)",
      language: "config",
      load: () => import("@/snippets/clustered-index/orders.sql?raw"),
    },
  ],
};
