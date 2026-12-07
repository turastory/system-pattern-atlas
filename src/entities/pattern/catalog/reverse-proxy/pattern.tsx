import type { Pattern } from "@/entities/pattern/model/pattern";

export const reverseProxyPattern: Pattern = {
  slug: "reverse-proxy",
  name: "Reverse Proxy",
  nameKo: "리버스 프록시",
  aliases: [
    "NGINX",
    "proxy_pass",
    "TLS termination",
    "TLS 종료",
    "X-Forwarded-For",
    "Forwarded",
    "proxy_buffering",
    "proxy_next_upstream",
    "httputil.ReverseProxy",
  ],
  kind: "concept",
  category: "request-path",
  summary: "클라이언트 요청을 대신 받아 뒤의 서버로 전달하고 응답을 돌려줍니다",
  description:
    "클라이언트와 백엔드 사이에서 요청을 대신 받아 뒤의 서버에 전달하고, 받은 응답을 클라이언트에 돌려주는 서버입니다. 클라이언트는 프록시 주소 하나만 알고, 프록시가 호스트와 경로를 보고 백엔드를 고릅니다. TLS를 여기서 끝내고, 클라이언트 주소를 X-Forwarded-For나 Forwarded 헤더로 넘기고, 응답을 버퍼에 받아 백엔드를 먼저 풀어 주고, 백엔드가 늦으면 504로 답하거나 다른 서버로 다시 보냅니다.",
  tags: ["nginx", "HTTP", "X-Forwarded-For", "TLS", "TypeScript", "Go", "nginx.conf"],
  loadGuide: () => import("@/entities/pattern/catalog/reverse-proxy/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/reverse-proxy/ReverseProxyStory").then(
      (m) => m.ReverseProxyStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/reverse-proxy/ReverseProxyThumbnail").then(
      (m) => m.ReverseProxyThumbnail,
    ),
  sources: [
    {
      fileName: "clientIp.ts",
      role: "TypeScript (the client address a backend can trust from X-Forwarded-For, and a Forwarded parser)",
      language: "typescript",
      load: () => import("@/snippets/reverse-proxy/clientIp.ts?raw"),
    },
    {
      fileName: "proxy.go",
      role: "Go (a routing reverse proxy on httputil.ReverseProxy, and the recorded runs' ClientIP)",
      language: "go",
      load: () => import("@/snippets/reverse-proxy/proxy.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx 1.30 config the recorded runs used (TLS, routing, headers, buffering, timeouts, retries)",
      language: "config",
      load: () => import("@/snippets/reverse-proxy/nginx.conf?raw"),
    },
  ],
};
