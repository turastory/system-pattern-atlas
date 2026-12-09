import type { Pattern } from "@/entities/pattern/model/pattern";

export const noTimeoutPattern: Pattern = {
  slug: "no-timeout",
  name: "Missing Timeout",
  nameKo: "타임아웃 없음",
  aliases: [
    "infinite wait",
    "default timeout",
    "missing timeout",
    "no deadline",
    "무한 대기",
    "기본 타임아웃",
    "타임아웃 누락",
  ],
  kind: "antipattern",
  category: "ops-anti",
  summary: "기본값이 무한 대기인 클라이언트로 호출해 스레드와 연결이 묶입니다",
  description:
    "타임아웃 없는 클라이언트로 원격 호출을 보내는 안티패턴입니다. 기본값이 없음인 경우가 많습니다. Go의 http.DefaultClient는 Timeout이 0이고, Python Requests는 타임아웃을 주지 않으면 기다리며, gRPC는 기본으로 기한을 두지 않습니다. 의존성이 응답하지 않으면 호출마다 고루틴이나 스레드, 연결, 메모리를 기다리는 동안 붙잡고, 작업자 수가 정해진 풀은 모든 작업자가 기다리는 순간 멈춥니다. go test 안에서 응답하지 않는 실제 httptest 서버를 호출자 100개와 작업자 10개 풀로 부르며 타임아웃 없음, Client.Timeout, 컨텍스트 기한을 비교하고, gRPC 서비스 설정의 timeout을 grpc-go가 적용하는지 확인합니다.",
  tags: ["Go", "net/http", "gRPC", "TypeScript", "Python Requests"],
  loadGuide: () => import("@/entities/pattern/catalog/no-timeout/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/no-timeout/NoTimeoutStory").then((m) => m.NoTimeoutStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/no-timeout/NoTimeoutThumbnail").then(
      (m) => m.NoTimeoutThumbnail,
    ),
  sources: [
    {
      fileName: "pool.ts",
      role: "TypeScript (the worker pool on a virtual clock, with and without a timeout; the story replays the recorded pool runs with it)",
      language: "typescript",
      load: () => import("@/snippets/no-timeout/pool.ts?raw"),
    },
    {
      fileName: "client.go",
      role: "Go (net/http client with Client.Timeout or a context deadline, and the worker pool; the recorded runs used it against an httptest server inside go test)",
      language: "go",
      load: () => import("@/snippets/no-timeout/client.go?raw"),
    },
    {
      fileName: "service-config.json",
      role: "gRPC service config with a method timeout; applied by grpc-go v1.85.0 to a call to a server that never answers in the recorded run",
      language: "config",
      load: () => import("@/snippets/no-timeout/service-config.json?raw"),
    },
  ],
};
