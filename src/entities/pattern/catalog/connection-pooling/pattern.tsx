import type { Pattern } from "@/entities/pattern/model/pattern";

export const connectionPoolingPattern: Pattern = {
  slug: "connection-pooling",
  name: "Connection Pooling",
  nameKo: "커넥션 풀링",
  aliases: [
    "pool",
    "connection pool",
    "커넥션 풀",
    "pg.Pool",
    "PgBouncer",
    "transaction pooling",
    "SetMaxOpenConns",
    "max_connections",
  ],
  kind: "pattern",
  category: "connection",
  summary: "만든 연결을 버리지 않고 재사용합니다",
  description:
    "DB 연결을 요청마다 열고 닫지 않고, 연 연결을 풀에 두었다가 다음 요청에 빌려주는 패턴입니다. PostgreSQL은 연결마다 백엔드 프로세스를 띄우고 인증을 거치므로, 연결을 다시 쓰면 그 비용이 첫 요청에만 듭니다. 대신 풀 크기의 합이 서버의 max_connections 아래여야 하고, 풀이 모자라면 요청이 연결을 기다립니다. PgBouncer의 트랜잭션 풀링은 서버 연결을 트랜잭션 동안만 빌려줘 더 많은 클라이언트를 받지만, 세션 상태는 클라이언트를 따라가지 않습니다.",
  tags: ["PostgreSQL", "PgBouncer", "node-postgres", "database/sql", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/connection-pooling/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/connection-pooling/ConnectionPoolingStory").then(
      (m) => m.ConnectionPoolingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/connection-pooling/ConnectionPoolingThumbnail").then(
      (m) => m.ConnectionPoolingThumbnail,
    ),
  sources: [
    {
      fileName: "pool.ts",
      role: "TypeScript (a pool with max, acquireTimeoutMillis and idleTimeoutMillis; the recorded runs)",
      language: "typescript",
      load: () => import("@/snippets/connection-pooling/pool.ts?raw"),
    },
    {
      fileName: "pool.go",
      role: "Go (sizing database/sql's own pool and capping the wait with a context)",
      language: "go",
      load: () => import("@/snippets/connection-pooling/pool.go?raw"),
    },
    {
      fileName: "pgbouncer.ini",
      role: "PgBouncer 1.26 in transaction pooling mode, the file the recorded runs started it with",
      language: "config",
      load: () => import("@/snippets/connection-pooling/pgbouncer.ini?raw"),
    },
  ],
};
