import type { Pattern } from "@/entities/pattern/model/pattern";

export const deadlockPattern: Pattern = {
  slug: "deadlock",
  name: "Deadlock",
  nameKo: "교착 상태",
  aliases: [
    "lock wait cycle",
    "deadlock detected",
    "ER_LOCK_DEADLOCK",
    "1213",
    "40P01",
    "deadlock_timeout",
    "innodb_deadlock_detect",
    "데드락",
    "교착",
  ],
  kind: "concept",
  category: "locking",
  summary: "두 트랜잭션이 서로가 가진 잠금을 기다려 둘 다 진행하지 못합니다",
  description:
    "두 트랜잭션이 각자 잠금을 쥔 채 상대의 잠금을 기다려 어느 쪽도 끝나지 않는 상태입니다. MySQL InnoDB는 잠금 대기가 생길 때 바로 순환을 찾아, 넣고 고치고 지운 행이 적은 쪽을 골라 그 트랜잭션 전체를 ERROR 1213 (40001)로 되돌리려 합니다. PostgreSQL은 deadlock_timeout(기본 1초)만큼 기다린 뒤 검사해 한 트랜잭션을 SQLSTATE 40P01로 중단합니다. 되돌려진 쪽은 애플리케이션이 트랜잭션을 처음부터 다시 실행해야 하고, 여러 행을 늘 같은 순서로 잠그면 대부분 피할 수 있습니다.",
  tags: ["MySQL", "InnoDB", "PostgreSQL", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/deadlock/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/deadlock/DeadlockDemo").then((m) => m.DeadlockDemo),
  loadStory: () =>
    import("@/entities/pattern/catalog/deadlock/DeadlockStory").then((m) => m.DeadlockStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/deadlock/DeadlockThumbnail").then(
      (m) => m.DeadlockThumbnail,
    ),
  sources: [
    {
      fileName: "deadlock.ts",
      role: "TypeScript (mysql2)",
      language: "typescript",
      load: () => import("@/snippets/deadlock/deadlock.ts?raw"),
    },
    {
      fileName: "deadlock.go",
      role: "Go (database/sql, PostgreSQL)",
      language: "go",
      load: () => import("@/snippets/deadlock/deadlock.go?raw"),
    },
    {
      fileName: "my.cnf",
      role: "MySQL (my.cnf)",
      language: "config",
      load: () => import("@/snippets/deadlock/my.cnf?raw"),
    },
  ],
};
