import type { Pattern } from "@/entities/pattern/model/pattern";

export const snapshotIsolationPattern: Pattern = {
  slug: "snapshot-isolation",
  name: "Snapshot Isolation",
  nameKo: "스냅샷 격리",
  aliases: [
    "SI",
    "first-committer-wins",
    "first-updater-wins",
    "could not serialize access due to concurrent update",
    "ORA-08177",
    "SNAPSHOT isolation",
    "consistent read",
    "WITH CONSISTENT SNAPSHOT",
    "read-only transaction anomaly",
    "읽기 전용 트랜잭션 이상",
  ],
  kind: "concept",
  category: "isolation-anomaly",
  summary: "트랜잭션 시작 시점의 스냅샷만 읽고, 같은 행을 먼저 쓴 쪽이 이깁니다",
  description:
    "트랜잭션은 시작 시점에 커밋돼 있던 데이터의 스냅샷만 읽고, 다른 트랜잭션의 이후 커밋은 보지 않습니다. 두 트랜잭션이 같은 행을 고치면 먼저 커밋하거나 먼저 고친 쪽만 남고 다른 쪽은 되돌려집니다. 더티 리드, 반복 불가능한 읽기, 갱신 손실은 막지만 서로 다른 행을 고치는 쓰기 스큐와 읽기 전용 트랜잭션 이상은 막지 못합니다. PostgreSQL에서는 REPEATABLE READ, Oracle에서는 SERIALIZABLE이라는 이름으로 제공됩니다.",
  tags: ["PostgreSQL", "MySQL", "InnoDB", "Oracle", "SQL Server", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/snapshot-isolation/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/snapshot-isolation/SnapshotIsolationDemo").then(
      (m) => m.SnapshotIsolationDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/snapshot-isolation/SnapshotIsolationStory").then(
      (m) => m.SnapshotIsolationStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/snapshot-isolation/SnapshotIsolationThumbnail").then(
      (m) => m.SnapshotIsolationThumbnail,
    ),
  sources: [
    {
      fileName: "snapshotIsolation.ts",
      role: "TypeScript (node-postgres, mysql2)",
      language: "typescript",
      load: () => import("@/snippets/snapshot-isolation/snapshotIsolation.ts?raw"),
    },
    {
      fileName: "snapshot_isolation.go",
      role: "Go (database/sql)",
      language: "go",
      load: () => import("@/snippets/snapshot-isolation/snapshot_isolation.go?raw"),
    },
    {
      fileName: "postgresql.conf",
      role: "PostgreSQL (postgresql.conf)",
      language: "config",
      load: () => import("@/snippets/snapshot-isolation/postgresql.conf?raw"),
    },
  ],
};
