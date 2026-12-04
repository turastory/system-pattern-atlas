import type { Pattern } from "@/entities/pattern/model/pattern";

export const serializableSnapshotIsolationPattern: Pattern = {
  slug: "serializable-snapshot-isolation",
  name: "Serializable Snapshot Isolation",
  nameKo: "직렬화 가능 스냅샷 격리",
  aliases: [
    "SSI",
    "PostgreSQL SERIALIZABLE",
    "could not serialize access due to read/write dependencies among transactions",
    "40001",
    "serialization_failure",
    "SIReadLock",
    "predicate lock",
    "READ ONLY DEFERRABLE",
    "dangerous structure",
    "rw-conflict",
  ],
  kind: "concept",
  category: "isolation-anomaly",
  summary: "스냅샷 격리 위에서 위험한 읽기/쓰기 의존을 찾아 한쪽을 실패시켜 직렬화를 보장합니다",
  description:
    "스냅샷 격리로 읽고 쓰면서 동시 트랜잭션 사이의 읽기/쓰기 의존(rw-conflict)을 추적합니다. 두 의존이 이어진 위험한 구조가 생기면 한 트랜잭션을 SQLSTATE 40001로 되돌려, 커밋된 결과가 어떤 직렬 실행과도 같게 만듭니다. 잠금 대기를 더하지 않는 대신 이상이 없는데도 되돌리는 경우가 있어 재시도 코드가 필요합니다. PostgreSQL 9.1부터 SERIALIZABLE이 이 방식입니다.",
  tags: ["PostgreSQL", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/serializable-snapshot-isolation/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/serializable-snapshot-isolation/SsiStory").then(
      (m) => m.SsiStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/serializable-snapshot-isolation/SsiThumbnail").then(
      (m) => m.SsiThumbnail,
    ),
  sources: [
    {
      fileName: "serializable.ts",
      role: "TypeScript (node-postgres)",
      language: "typescript",
      load: () => import("@/snippets/serializable-snapshot-isolation/serializable.ts?raw"),
    },
    {
      fileName: "serializable.go",
      role: "Go (database/sql)",
      language: "go",
      load: () => import("@/snippets/serializable-snapshot-isolation/serializable.go?raw"),
    },
    {
      fileName: "postgresql.conf",
      role: "PostgreSQL (postgresql.conf)",
      language: "config",
      load: () => import("@/snippets/serializable-snapshot-isolation/postgresql.conf?raw"),
    },
  ],
};
