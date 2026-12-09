import type { Pattern } from "@/entities/pattern/model/pattern";

export const improperInstantiationPattern: Pattern = {
  slug: "improper-instantiation",
  name: "Improper Instantiation",
  nameKo: "부적절한 인스턴스 생성",
  aliases: [
    "client per request",
    "new HttpClient per request",
    "socket exhaustion",
    "port exhaustion",
    "요청마다 새 클라이언트",
    "소켓 고갈",
    "포트 고갈",
  ],
  kind: "antipattern",
  category: "ops-anti",
  summary:
    "한 번 만들어 공유해야 할 HTTP 클라이언트나 DB 클라이언트를 요청마다 새로 만들어 소켓과 연결이 고갈됩니다",
  description:
    "HTTP 클라이언트나 데이터베이스 클라이언트처럼 한 번 만들어 공유하도록 설계된 객체를 요청마다 새로 만드는 안티패턴입니다. 새 클라이언트마다 커넥션 풀이 따로 생겨 요청마다 TCP(와 TLS) 연결을 새로 열고, 이전 연결은 열린 채 남거나 TIME_WAIT에 머물러 포트, 소켓, 서버의 연결 수를 소진합니다. 스레드 안전한 클라이언트를 시작할 때 하나 만들어 쓰는 쪽에 넘기고, 풀 크기를 동시 요청에 맞춥니다. 한 머신에서 기록한 로컬 실행으로, 테스트 서버에 요청 1,000개를 요청마다 새 Go http.Client로, 요청 뒤 유휴 연결을 닫으며, 공유 클라이언트 하나로 보내 비교하고, HTTP와 TLS 요청 하나의 비용을 벤치마크로 잽니다.",
  tags: ["Go", "net/http", "TypeScript", "Node.js", "pgx", "TLS"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/improper-instantiation/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/improper-instantiation/ImproperInstantiationStory").then(
      (m) => m.ImproperInstantiationStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/improper-instantiation/ImproperInstantiationThumbnail").then(
      (m) => m.ImproperInstantiationThumbnail,
    ),
  sources: [
    {
      fileName: "client.ts",
      role: "TypeScript (Node.js: one shared http.Agent against a new Agent per request)",
      language: "typescript",
      load: () => import("@/snippets/improper-instantiation/client.ts?raw"),
    },
    {
      fileName: "client.go",
      role: "Go (one shared http.Client against a new one per request, with a ConnState counter; the recorded runs used it)",
      language: "go",
      load: () => import("@/snippets/improper-instantiation/client.go?raw"),
    },
    {
      fileName: "database-url.env",
      role: "pgx pool settings in a connection string, for the one pool a process shares; parsed by pgxpool v5.13.0 in the recorded run",
      language: "config",
      load: () => import("@/snippets/improper-instantiation/database-url.env?raw"),
    },
  ],
};
