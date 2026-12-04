import type { Pattern } from "@/entities/pattern/model/pattern";

export const monotonicReadsPattern: Pattern = {
  slug: "monotonic-reads",
  name: "Monotonic Reads",
  nameKo: "단조 읽기",
  aliases: [
    "monotonic read",
    "monotonic read consistency",
    "session guarantees",
    "sticky replica",
    "resourceVersion",
    "pg_last_wal_replay_lsn",
    "세션 보장",
    "고정 복제본",
    "값이 뒤로 감",
  ],
  kind: "concept",
  category: "consistency-model",
  summary: "한 번 본 값보다 오래된 값을 다시 보지 않습니다",
  description:
    "한 프로세스가 어떤 상태를 읽었다면 그 뒤의 읽기가 그보다 이전 상태를 돌려주지 않는다는 세션 보장입니다. 같은 프로세스의 읽기에만 적용하고, 값이 최신이라는 보장은 아닙니다. 지연이 다른 복제본을 오가며 읽으면 값이 뒤로 갈 수 있어, 사용자를 한 복제본에 고정하거나 이미 읽은 위치를 들고 다니며 그만큼 따라온 복제본에서만 읽습니다(PostgreSQL LSN, Kubernetes resourceVersion, Cosmos DB 세션 토큰). PostgreSQL 17.12 프라이머리와 두 비동기 복제본으로 기록한 실행을 장면으로 보여 줍니다.",
  tags: ["PostgreSQL", "Kubernetes", "MongoDB", "Azure Cosmos DB", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/monotonic-reads/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/monotonic-reads/MonotonicReadsStory").then(
      (m) => m.MonotonicReadsStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/monotonic-reads/MonotonicReadsThumbnail").then(
      (m) => m.MonotonicReadsThumbnail,
    ),
  sources: [
    {
      fileName: "monotonicReads.ts",
      role: "TypeScript (node-postgres)",
      language: "typescript",
      load: () => import("@/snippets/monotonic-reads/monotonicReads.ts?raw"),
    },
    {
      fileName: "monotonic_reads.go",
      role: "Go (database/sql)",
      language: "go",
      load: () => import("@/snippets/monotonic-reads/monotonic_reads.go?raw"),
    },
    {
      fileName: "monotonic_reads.sql",
      role: "SQL (PostgreSQL 17)",
      language: "config",
      load: () => import("@/snippets/monotonic-reads/monotonic_reads.sql?raw"),
    },
  ],
};
