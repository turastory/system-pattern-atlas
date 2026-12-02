import type { Pattern } from "@/entities/pattern/model/pattern";

export const mvccPattern: Pattern = {
  slug: "mvcc",
  name: "MVCC",
  nameKo: "다중 버전 동시성 제어",
  aliases: [
    "multi-version concurrency control",
    "multiversion concurrency control",
    "다중 버전",
    "row version",
    "xmin",
    "xmax",
    "dead tuple",
    "VACUUM",
    "autovacuum",
    "table bloat",
    "테이블 비대화",
    "undo log",
    "read view",
    "purge",
    "history list length",
  ],
  kind: "concept",
  category: "locking",
  summary: "행의 이전 버전을 남겨 두어 읽기가 쓰기를 기다리지 않게 합니다",
  description:
    "쓰기마다 행의 새 버전을 만들고, 읽기는 자기 스냅샷에서 보이는 버전을 읽습니다. 읽기와 쓰기가 서로 기다리지 않는 대신, 아무도 보지 않게 된 버전을 누군가 지워야 합니다. PostgreSQL은 모든 버전을 테이블 안에 두고 VACUUM이 지웁니다. MySQL InnoDB는 행을 제자리에서 고치고 이전 버전을 undo 로그에 두며 purge가 지웁니다. 오래 열린 트랜잭션이 있는 동안 갱신이 이어지면 PostgreSQL은 테이블이 커지고, InnoDB는 History list length가 늘고 오래된 읽기가 느려집니다.",
  tags: ["PostgreSQL", "MySQL", "InnoDB", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/mvcc/guide").then((m) => m.guide),
  loadPreview: () => import("@/entities/pattern/catalog/mvcc/MvccDemo").then((m) => m.MvccDemo),
  loadStory: () => import("@/entities/pattern/catalog/mvcc/MvccStory").then((m) => m.MvccStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/mvcc/MvccThumbnail").then((m) => m.MvccThumbnail),
  sources: [
    {
      fileName: "mvcc.ts",
      role: "TypeScript (visibility rules, node-postgres, mysql2)",
      language: "typescript",
      load: () => import("@/snippets/mvcc/mvcc.ts?raw"),
    },
    {
      fileName: "mvcc.go",
      role: "Go (database/sql)",
      language: "go",
      load: () => import("@/snippets/mvcc/mvcc.go?raw"),
    },
    {
      fileName: "postgresql.conf",
      role: "PostgreSQL (postgresql.conf)",
      language: "config",
      load: () => import("@/snippets/mvcc/postgresql.conf?raw"),
    },
  ],
};
