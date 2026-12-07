import type { Pattern } from "@/entities/pattern/model/pattern";

export const httpKeepAlivePattern: Pattern = {
  slug: "http-keep-alive",
  name: "HTTP Keep-Alive",
  nameKo: "HTTP 연결 재사용",
  aliases: [
    "keep-alive",
    "persistent connection",
    "connection reuse",
    "지속 연결",
    "keepalive_timeout",
    "upstream keepalive",
    "IdleConnTimeout",
    "MaxIdleConnsPerHost",
  ],
  kind: "concept",
  category: "request-path",
  summary: "연결을 끊지 않고 다음 요청에 재사용합니다",
  description:
    "HTTP/1.1은 응답 뒤에도 TCP 연결을 열어 두고 다음 요청에 다시 씁니다. 요청마다 TCP와 TLS 핸드셰이크 왕복을 다시 내지 않아도 됩니다. 클라이언트는 유휴 연결을 호스트별 풀에 두고, 프록시는 백엔드와의 연결을 따로 재사용합니다. 어느 쪽이든 유휴 연결을 언제든 닫을 수 있어서, 서버가 닫는 순간 보낸 요청은 실패할 수 있습니다. 클라이언트의 유휴 타임아웃을 서버보다 짧게 두는 이유입니다.",
  tags: ["HTTP/1.1", "nginx", "Go net/http", "Node.js", "TypeScript", "Go", "nginx.conf"],
  loadGuide: () => import("@/entities/pattern/catalog/http-keep-alive/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/http-keep-alive/HttpKeepAliveStory").then(
      (m) => m.HttpKeepAliveStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/http-keep-alive/HttpKeepAliveThumbnail").then(
      (m) => m.HttpKeepAliveThumbnail,
    ),
  sources: [
    {
      fileName: "keepAlive.ts",
      role: "TypeScript (a Node.js agent that keeps connections and drops idle ones before the server)",
      language: "typescript",
      load: () => import("@/snippets/http-keep-alive/keepAlive.ts?raw"),
    },
    {
      fileName: "keepalive.go",
      role: "Go (an http.Transport pool sized for concurrency, and the recorded runs' backend)",
      language: "go",
      load: () => import("@/snippets/http-keep-alive/keepalive.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx 1.30 config the recorded runs used (upstream keepalive, keepalive_timeout, keepalive_requests)",
      language: "config",
      load: () => import("@/snippets/http-keep-alive/nginx.conf?raw"),
    },
  ],
};
