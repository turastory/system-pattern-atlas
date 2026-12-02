import type { Pattern } from "@/entities/pattern/model/pattern";

export const pessimisticLockingPattern: Pattern = {
  slug: "pessimistic-locking",
  name: "Pessimistic Locking",
  nameKo: "비관적 잠금",
  aliases: [
    "SELECT FOR UPDATE",
    "FOR UPDATE",
    "FOR SHARE",
    "row lock",
    "행 잠금",
    "NOWAIT",
    "SKIP LOCKED",
    "PESSIMISTIC_WRITE",
    "lock_timeout",
    "innodb_lock_wait_timeout",
  ],
  kind: "pattern",
  category: "locking",
  summary: "고칠 행을 읽을 때 먼저 잠가 다른 트랜잭션이 커밋 전까지 고치지 못하게 합니다",
  description:
    "트랜잭션이 고칠 행을 SELECT ... FOR UPDATE로 읽어 잠그고, 판단과 쓰기를 마친 뒤 커밋해 잠금을 풉니다. 같은 행을 잠그려는 다른 트랜잭션은 기다렸다가 새 값을 읽습니다. 기다리지 않으려면 NOWAIT로 바로 실패하거나 SKIP LOCKED로 잠긴 행을 건너뜁니다. PostgreSQL은 조회가 돌려준 행만, MySQL InnoDB는 조회가 훑은 인덱스 레코드를 잠급니다.",
  tags: ["PostgreSQL", "MySQL", "InnoDB", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/pessimistic-locking/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/pessimistic-locking/PessimisticLockingDemo").then(
      (m) => m.PessimisticLockingDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/pessimistic-locking/PessimisticLockingStory").then(
      (m) => m.PessimisticLockingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/pessimistic-locking/PessimisticLockingThumbnail").then(
      (m) => m.PessimisticLockingThumbnail,
    ),
  sources: [
    {
      fileName: "pessimisticLocking.ts",
      role: "TypeScript (node-postgres)",
      language: "typescript",
      load: () => import("@/snippets/pessimistic-locking/pessimisticLocking.ts?raw"),
    },
    {
      fileName: "pessimistic_locking.go",
      role: "Go (database/sql, PostgreSQL)",
      language: "go",
      load: () => import("@/snippets/pessimistic-locking/pessimistic_locking.go?raw"),
    },
    {
      fileName: "my.cnf",
      role: "MySQL InnoDB (my.cnf)",
      language: "config",
      load: () => import("@/snippets/pessimistic-locking/my.cnf?raw"),
    },
  ],
};
