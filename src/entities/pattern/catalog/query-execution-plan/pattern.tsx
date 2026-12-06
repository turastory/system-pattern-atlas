import type { Pattern } from "@/entities/pattern/model/pattern";

export const queryExecutionPlanPattern: Pattern = {
  slug: "query-execution-plan",
  name: "Query Execution Plan",
  nameKo: "실행 계획",
  aliases: [
    "EXPLAIN",
    "EXPLAIN ANALYZE",
    "query plan",
    "execution plan",
    "쿼리 플랜",
    "auto_explain",
    "Seq Scan",
    "Rows Removed by Filter",
  ],
  kind: "concept",
  category: "query-perf",
  summary:
    "옵티마이저가 고른 인덱스, 조인 순서, 예상 행 수를 보여 줘 느린 쿼리의 원인을 찾게 합니다",
  description:
    "옵티마이저가 쿼리를 어떻게 실행하기로 했는지 보여 주는 노드 트리입니다. 노드마다 읽는 방법(Seq Scan, Index Scan 등)과 조인 방법, 예상 비용과 예상 행 수가 붙습니다. EXPLAIN은 계획만 보여 주고, EXPLAIN ANALYZE는 쿼리를 실제로 실행해 노드마다 실제 행 수, 반복 횟수(loops), 시간을 함께 보여 줍니다. PostgreSQL에서 예상 행 수는 ANALYZE가 모은 통계로 계산하므로, 예상과 실제가 크게 다른 노드가 잘못된 계획의 단서입니다. PostgreSQL과 MySQL 모두 EXPLAIN과 EXPLAIN ANALYZE를 지원하지만 출력 형식과 항목은 다릅니다.",
  tags: ["PostgreSQL", "MySQL", "InnoDB", "EXPLAIN", "TypeScript", "Go", "SQL"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/query-execution-plan/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/query-execution-plan/QueryExecutionPlanStory").then(
      (m) => m.QueryExecutionPlanStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/query-execution-plan/QueryExecutionPlanThumbnail").then(
      (m) => m.QueryExecutionPlanThumbnail,
    ),
  sources: [
    {
      fileName: "planCheck.ts",
      role: "TypeScript (reads EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) and flags misestimates; the recorded runs)",
      language: "typescript",
      load: () => import("@/snippets/query-execution-plan/planCheck.ts?raw"),
    },
    {
      fileName: "plan_check.go",
      role: "Go (the same plan reader with encoding/json)",
      language: "go",
      load: () => import("@/snippets/query-execution-plan/plan_check.go?raw"),
    },
    {
      fileName: "explain.sql",
      role: "PostgreSQL 17 SQL the recorded runs ran with psql (EXPLAIN, EXPLAIN ANALYZE, statistics)",
      language: "config",
      load: () => import("@/snippets/query-execution-plan/explain.sql?raw"),
    },
  ],
};
