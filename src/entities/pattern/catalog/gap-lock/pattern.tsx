import type { Pattern } from "@/entities/pattern/model/pattern";

export const gapLockPattern: Pattern = {
  slug: "gap-lock",
  name: "Gap Lock",
  nameKo: "갭 잠금",
  aliases: [
    "next-key lock",
    "gap locking",
    "insert intention lock",
    "X,GAP",
    "supremum pseudo-record",
    "갭 잠금",
    "넥스트 키 락",
    "삽입 의도 잠금",
  ],
  kind: "concept",
  category: "locking",
  summary: "인덱스 레코드 사이 빈 구간을 잠가 그 자리에 새 행이 끼어들지 못하게 합니다",
  description:
    "MySQL InnoDB가 인덱스 레코드 사이 구간에 거는 잠금입니다. REPEATABLE READ의 잠금 읽기, UPDATE, DELETE는 훑은 인덱스 범위에 next-key 잠금(레코드와 앞 갭)과 갭 잠금을 걸어, 다른 트랜잭션의 INSERT가 커밋까지 기다리게 합니다. 행이 없는 키를 FOR UPDATE로 확인해도 갭이 잠깁니다. 갭 잠금끼리는 충돌하지 않아, 같은 갭을 잡은 두 트랜잭션이 각자 INSERT하면 교착 상태가 됩니다. READ COMMITTED는 외래 키와 중복 키 검사 외에는 갭 잠금을 쓰지 않고, PostgreSQL에는 갭 잠금이 없습니다.",
  tags: ["MySQL", "InnoDB", "PostgreSQL", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/gap-lock/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/gap-lock/GapLockDemo").then((m) => m.GapLockDemo),
  loadStory: () =>
    import("@/entities/pattern/catalog/gap-lock/GapLockStory").then((m) => m.GapLockStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/gap-lock/GapLockThumbnail").then((m) => m.GapLockThumbnail),
  sources: [
    {
      fileName: "gapLock.ts",
      role: "TypeScript (mysql2)",
      language: "typescript",
      load: () => import("@/snippets/gap-lock/gapLock.ts?raw"),
    },
    {
      fileName: "gap_lock.go",
      role: "Go (database/sql, MySQL)",
      language: "go",
      load: () => import("@/snippets/gap-lock/gap_lock.go?raw"),
    },
    {
      fileName: "my.cnf",
      role: "MySQL (my.cnf)",
      language: "config",
      load: () => import("@/snippets/gap-lock/my.cnf?raw"),
    },
  ],
};
