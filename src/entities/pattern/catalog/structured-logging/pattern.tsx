import type { Pattern } from "@/entities/pattern/model/pattern";

export const structuredLoggingPattern: Pattern = {
  slug: "structured-logging",
  name: "Structured Logging",
  nameKo: "구조화 로깅",
  aliases: [
    "structured logs",
    "JSON logging",
    "log/slog",
    "logfmt",
    "canonical log line",
    "request_id",
    "구조화 로그",
    "JSON 로그",
  ],
  kind: "pattern",
  category: "signals",
  summary: "로그를 정해진 스키마의 필드로 남겨 기계가 검색하고 집계할 수 있게 합니다",
  description:
    "로그를 사람이 읽을 문장 대신 정해진 이름의 필드로 남기는 방식입니다. Go의 log/slog JSONHandler처럼 한 줄에 JSON 객체 하나를 쓰면 jq나 로그 수집기가 route, status, user_id 같은 필드로 정확히 거를 수 있습니다. 문장을 grep으로 찾으면 다른 형식으로 쓴 줄을 놓치고, 사용자 입력 속 글자에 잘못 걸립니다. 줄바꿈이 든 입력이 가짜 줄을 만드는 로그 인젝션도 값을 필드 안에 인코딩하면 막힙니다. 서비스마다 같은 request_id를 남기면 서비스 사이의 줄을 이을 수 있습니다. 대가는 줄마다 늘어나는 바이트와, 모든 코드가 같은 필드 이름을 쓰도록 맞추는 일입니다.",
  tags: ["log/slog", "jq", "Vector", "OWASP", "Go", "TypeScript"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/structured-logging/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/structured-logging/StructuredLoggingStory").then(
      (m) => m.StructuredLoggingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/structured-logging/StructuredLoggingThumbnail").then(
      (m) => m.StructuredLoggingThumbnail,
    ),
  sources: [
    {
      fileName: "logs.ts",
      role: "TypeScript (filter JSON log lines by field, compare with the truth, join by request_id or by time; the recorded runs were summarized with it)",
      language: "typescript",
      load: () => import("@/snippets/structured-logging/logs.ts?raw"),
    },
    {
      fileName: "requestlog.go",
      role: "Go (one log/slog JSON line per request with fixed fields, X-Request-ID propagation; both recorded services logged through it)",
      language: "go",
      load: () => import("@/snippets/structured-logging/requestlog.go?raw"),
    },
    {
      fileName: "vector.yaml",
      role: "Vector 0.63 config that parses JSON lines and keeps /checkout 5xx; vector validate passed and the recorded run used it",
      language: "config",
      load: () => import("@/snippets/structured-logging/vector.yaml?raw"),
    },
  ],
};
