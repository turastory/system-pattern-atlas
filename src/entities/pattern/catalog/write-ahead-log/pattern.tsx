import type { Pattern } from "@/entities/pattern/model/pattern";

export const writeAheadLogPattern: Pattern = {
  slug: "write-ahead-log",
  name: "Write-Ahead Log",
  nameKo: "선행 기록 로그",
  aliases: [
    "WAL",
    "redo log",
    "write-ahead logging",
    "REDO",
    "crash recovery",
    "장애 복구",
    "checkpoint",
    "체크포인트",
    "LSN",
    "pg_waldump",
    "full_page_writes",
    "synchronous_commit",
    "비동기 커밋",
    "asynchronous commit",
    "innodb_flush_log_at_trx_commit",
  ],
  kind: "concept",
  category: "replication",
  summary:
    "데이터 파일을 고치기 전에 변경 내용을 로그에 먼저 디스크로 내려 장애 뒤 로그로 복구합니다",
  description:
    "데이터 파일의 변경은 그 변경을 설명하는 로그 레코드가 영구 저장소에 flush된 뒤에만 씁니다. 커밋은 순차로 쓰는 로그만 flush하면 되고, 바뀐 데이터 페이지는 나중에 체크포인트가 씁니다. 장애 뒤에는 마지막 체크포인트부터 로그를 다시 적용(REDO)해 커밋된 변경을 되살립니다. PostgreSQL은 이 로그를 WAL, MySQL InnoDB는 redo 로그라고 부릅니다. PostgreSQL synchronous_commit = off처럼 flush를 기다리지 않으면 응답한 최근 커밋을 잃을 수 있습니다.",
  tags: ["PostgreSQL", "MySQL", "InnoDB", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/write-ahead-log/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/write-ahead-log/WriteAheadLogStory").then(
      (m) => m.WriteAheadLogStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/write-ahead-log/WriteAheadLogThumbnail").then(
      (m) => m.WriteAheadLogThumbnail,
    ),
  sources: [
    {
      fileName: "writeAheadLog.ts",
      role: "TypeScript (log, flush and redo rules)",
      language: "typescript",
      load: () => import("@/snippets/write-ahead-log/writeAheadLog.ts?raw"),
    },
    {
      fileName: "write_ahead_log.go",
      role: "Go (database/sql, WAL bytes per operation)",
      language: "go",
      load: () => import("@/snippets/write-ahead-log/write_ahead_log.go?raw"),
    },
    {
      fileName: "postgresql.conf",
      role: "PostgreSQL (postgresql.conf)",
      language: "config",
      load: () => import("@/snippets/write-ahead-log/postgresql.conf?raw"),
    },
  ],
};
