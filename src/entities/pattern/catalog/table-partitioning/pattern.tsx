import type { Pattern } from "@/entities/pattern/model/pattern";

export const tablePartitioningPattern: Pattern = {
  slug: "table-partitioning",
  name: "Table Partitioning",
  nameKo: "테이블 파티셔닝",
  aliases: [
    "range partitioning",
    "hash partitioning",
    "list partitioning",
    "partition pruning",
    "범위 파티셔닝",
    "파티션 프루닝",
    "DETACH PARTITION",
    "pg_partman",
  ],
  kind: "concept",
  category: "partitioning",
  summary:
    "한 DB 안에서 큰 테이블을 키 범위나 해시로 여러 파티션에 나눠 조회 때 필요한 파티션만 읽습니다",
  description:
    "한 DB 서버 안에서 큰 테이블을 파티션 키의 범위, 값 목록, 해시로 나눠 여러 파티션 테이블에 담는 기법입니다. PostgreSQL의 선언적 파티셔닝에서 부모 테이블은 저장 공간이 없고, 넣는 행은 파티션 키에 맞는 파티션으로 갑니다. WHERE 절이 파티션 키를 좁히면 파티션 프루닝으로 필요한 파티션만 읽고, 오래된 데이터는 DELETE 대신 파티션을 떼어 내 지웁니다. 키가 없는 조회는 모든 파티션을 읽고, 기본 키와 유일 제약에는 파티션 키가 들어가야 합니다.",
  tags: ["PostgreSQL", "MySQL", "pg_partman", "GitLab", "TypeScript", "Go", "SQL"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/table-partitioning/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/table-partitioning/TablePartitioningStory").then(
      (m) => m.TablePartitioningStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/table-partitioning/TablePartitioningThumbnail").then(
      (m) => m.TablePartitioningThumbnail,
    ),
  sources: [
    {
      fileName: "partitions.ts",
      role: "TypeScript (monthly partition bounds, their DDL and the partitions a key range touches; the recorded runs)",
      language: "typescript",
      load: () => import("@/snippets/table-partitioning/partitions.ts?raw"),
    },
    {
      fileName: "maintain.go",
      role: "Go (creating months ahead and dropping months past retention with DETACH CONCURRENTLY)",
      language: "go",
      load: () => import("@/snippets/table-partitioning/maintain.go?raw"),
    },
    {
      fileName: "partitioning.sql",
      role: "PostgreSQL 17 SQL the recorded runs ran with psql (pruning, the primary key rule, dropping a month)",
      language: "config",
      load: () => import("@/snippets/table-partitioning/partitioning.sql?raw"),
    },
  ],
};
