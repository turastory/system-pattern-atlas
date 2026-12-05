import type { Pattern } from "@/entities/pattern/model/pattern";

export const compositeIndexOrderPattern: Pattern = {
  slug: "composite-index-order",
  name: "Composite Index Column Order",
  nameKo: "복합 인덱스 컬럼 순서",
  aliases: [
    "leftmost prefix",
    "multi-column index",
    "multicolumn index",
    "concatenated index",
    "skip scan",
    "key_len",
    "Using filesort",
    "왼쪽 접두사",
    "다중 컬럼 인덱스",
  ],
  kind: "concept",
  category: "index",
  summary: "복합 인덱스는 앞쪽 컬럼부터 조건이 걸릴 때 탐색 범위를 가장 많이 줄입니다",
  description:
    "여러 컬럼으로 만든 B-tree 인덱스는 첫 컬럼으로 정렬하고, 같은 값 안에서 다음 컬럼으로 정렬합니다. 앞 컬럼의 등호 조건과 그다음 컬럼 하나의 범위 조건이 읽을 구간을 정하고, 범위 뒤 컬럼은 구간을 정하지 못하고 구간 안에서 항목을 거릅니다. 등호 컬럼을 앞에, 범위와 정렬 컬럼을 뒤에 두면 읽는 항목이 줄고 ORDER BY의 정렬도 생략됩니다. 앞 컬럼 조건이 없어도 MySQL 8.0.13과 PostgreSQL 18은 skip scan으로, PostgreSQL 17은 인덱스 전체를 읽어 인덱스를 쓸 수 있지만, 앞 컬럼 값이 많으면 이득이 사라집니다.",
  tags: ["MySQL", "InnoDB", "PostgreSQL", "MongoDB", "SQL", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/composite-index-order/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/composite-index-order/CompositeIndexOrderStory").then(
      (m) => m.CompositeIndexOrderStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/composite-index-order/CompositeIndexOrderThumbnail").then(
      (m) => m.CompositeIndexOrderThumbnail,
    ),
  sources: [
    {
      fileName: "indexPlan.ts",
      role: "TypeScript (access and filter columns, sort)",
      language: "typescript",
      load: () => import("@/snippets/composite-index-order/indexPlan.ts?raw"),
    },
    {
      fileName: "index_plan.go",
      role: "Go (access and filter columns, sort)",
      language: "go",
      load: () => import("@/snippets/composite-index-order/index_plan.go?raw"),
    },
    {
      fileName: "orders.sql",
      role: "MySQL 8.4 (CREATE INDEX, EXPLAIN key_len)",
      language: "config",
      load: () => import("@/snippets/composite-index-order/orders.sql?raw"),
    },
  ],
};
