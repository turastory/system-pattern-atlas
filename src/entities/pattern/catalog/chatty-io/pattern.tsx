import type { Pattern } from "@/entities/pattern/model/pattern";

export const chattyIoPattern: Pattern = {
  slug: "chatty-io",
  name: "Chatty I/O",
  nameKo: "잦은 I/O",
  aliases: [
    "chatty service",
    "chatty interface",
    "fine-grained remote calls",
    "수다스러운 I/O",
    "잦은 원격 호출",
  ],
  kind: "antipattern",
  category: "distributed-anti",
  summary: "작은 요청을 너무 많이 주고받아 왕복 지연이 쌓입니다",
  description:
    "속성마다 원격 호출을 하나씩 하거나 항목마다 쿼리를 하나씩 보내는 것처럼, 작업 하나가 작은 I/O 요청을 많이 보내 요청마다의 부담이 쌓이고 지연은 늘고 처리량은 떨어지는 안티패턴입니다. Azure 아키텍처 센터는 원격 객체를 로컬 객체처럼 다루는 코드와 레코드를 요청 하나씩 읽고 쓰는 코드를 흔한 원인으로 들고, 데이터를 더 크고 적은 요청으로 묶으라고 권합니다. 왕복 지연을 고정한 모델과 한 머신의 로컬 실행(loopback HTTP 위의 Go 클라이언트, 같은 프로세스의 SQLite)으로 항목마다 호출, 동시 호출, 묶음을 비교합니다.",
  tags: ["HTTP", "Go", "TypeScript", "SQLite", "Azure", "Sentry"],
  loadGuide: () => import("@/entities/pattern/catalog/chatty-io/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/chatty-io/ChattyIoStory").then((m) => m.ChattyIoStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/chatty-io/ChattyIoThumbnail").then(
      (m) => m.ChattyIoThumbnail,
    ),
  sources: [
    {
      fileName: "chattyCalls.ts",
      role: "TypeScript (per-item, concurrent and batched calls over a fixed-latency network; the story's model runs it)",
      language: "typescript",
      load: () => import("@/snippets/chatty-io/chattyCalls.ts?raw"),
    },
    {
      fileName: "users.go",
      role: "Go (an HTTP client fetching users one by one, concurrently and in bounded batches; the recorded benchmark ran it)",
      language: "go",
      load: () => import("@/snippets/chatty-io/users.go?raw"),
    },
    {
      fileName: "chatty-io.sql",
      role: "SQL for SQLite: users by one id and by a JSON array of ids; chattyIoSql.test.ts runs both with SQLite 3.53.4 (node:sqlite)",
      language: "config",
      load: () => import("@/snippets/chatty-io/chatty-io.sql?raw"),
    },
  ],
};
