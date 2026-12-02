import type { Pattern } from "@/entities/pattern/model/pattern";

export const connectionPoolExhaustionPattern: Pattern = {
  slug: "connection-pool-exhaustion",
  name: "Connection Pool Exhaustion",
  nameKo: "커넥션 풀 고갈",
  aliases: [
    "pool exhaustion",
    "connection timeout",
    "connection leak",
    "풀 고갈",
    "커넥션 누수",
    "커넥션 타임아웃",
    "maximumPoolSize",
    "connectionTimeout",
    "leakDetectionThreshold",
    "max_connections",
    "SQLTransientConnectionException",
  ],
  kind: "failure",
  category: "resource",
  summary:
    "느린 쿼리나 반납하지 않은 커넥션이 풀을 다 써서, 다른 요청이 커넥션을 기다리다 늦어지거나 실패합니다",
  description:
    "커넥션 풀은 정해진 수의 DB 커넥션을 빌려주고 돌려받습니다. 느린 쿼리나 닫지 않은 커넥션이 그 수를 다 쥐면, 쿼리가 빠른 요청도 커넥션을 기다립니다. 기다린 시간이 그대로 응답 지연이 되고, 대기 한도를 넘으면 요청이 실패합니다. 이때 DB는 한가할 수 있습니다.",
  tags: ["HikariCP", "PostgreSQL", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/connection-pool-exhaustion/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/connection-pool-exhaustion/ConnectionPoolExhaustionDemo").then(
      (m) => m.ConnectionPoolExhaustionDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/connection-pool-exhaustion/ConnectionPoolExhaustionStory").then(
      (m) => m.ConnectionPoolExhaustionStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/connection-pool-exhaustion/ConnectionPoolExhaustionThumbnail").then(
      (m) => m.ConnectionPoolExhaustionThumbnail,
    ),
  sources: [
    {
      fileName: "pool.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/connection-pool-exhaustion/pool.ts?raw"),
    },
    {
      fileName: "pool.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/connection-pool-exhaustion/pool.go?raw"),
    },
    {
      fileName: "hikari.properties",
      role: "HikariCP",
      language: "config",
      load: () => import("@/snippets/connection-pool-exhaustion/hikari.properties?raw"),
    },
  ],
};
