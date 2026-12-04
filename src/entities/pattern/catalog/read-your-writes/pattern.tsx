import type { Pattern } from "@/entities/pattern/model/pattern";

export const readYourWritesPattern: Pattern = {
  slug: "read-your-writes",
  name: "Read Your Writes",
  nameKo: "자기 쓰기 읽기",
  aliases: [
    "read-your-writes",
    "read-after-write",
    "read your own writes",
    "session consistency",
    "session guarantees",
    "sticky reads",
    "pg_last_wal_replay_lsn",
    "WAIT_FOR_EXECUTED_GTID_SET",
    "세션 일관성",
    "세션 보장",
    "쓴 직후 읽기",
  ],
  kind: "concept",
  category: "consistency-model",
  summary: "내가 쓴 값은 그 뒤 내 읽기에서 반드시 보입니다",
  description:
    "한 사용자가 쓴 값을 그 사용자의 뒤이은 읽기가 반드시 본다는 세션 보장입니다. 다른 사용자의 읽기에는 적용하지 않습니다. 비동기 복제본에서 읽으면 방금 커밋한 값을 못 볼 수 있어, 쓴 뒤 일정 시간 프라이머리에서 읽거나(Rails, GitLab) 쓰기의 위치를 기억해 복제본이 그만큼 따라왔는지 확인합니다(PostgreSQL LSN, MySQL GTID, Cosmos DB 세션 토큰). PostgreSQL 17.12 프라이머리와 비동기 복제본으로 기록한 실행을 장면으로 보여 줍니다.",
  tags: ["PostgreSQL", "MySQL", "Azure Cosmos DB", "Rails", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/read-your-writes/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/read-your-writes/ReadYourWritesStory").then(
      (m) => m.ReadYourWritesStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/read-your-writes/ReadYourWritesThumbnail").then(
      (m) => m.ReadYourWritesThumbnail,
    ),
  sources: [
    {
      fileName: "readYourWrites.ts",
      role: "TypeScript (node-postgres)",
      language: "typescript",
      load: () => import("@/snippets/read-your-writes/readYourWrites.ts?raw"),
    },
    {
      fileName: "read_your_writes.go",
      role: "Go (database/sql)",
      language: "go",
      load: () => import("@/snippets/read-your-writes/read_your_writes.go?raw"),
    },
    {
      fileName: "read_your_writes.sql",
      role: "SQL (PostgreSQL 17)",
      language: "config",
      load: () => import("@/snippets/read-your-writes/read_your_writes.sql?raw"),
    },
  ],
};
