import type { Pattern } from "@/entities/pattern/model/pattern";

export const tlsHandshakePattern: Pattern = {
  slug: "tls-handshake",
  name: "TLS Handshake",
  nameKo: "TLS 핸드셰이크",
  aliases: [
    "TLS 1.3",
    "TLS 1.2",
    "1-RTT",
    "0-RTT",
    "early data",
    "session resumption",
    "세션 재개",
    "session ticket",
    "PSK",
    "ClientHello",
    "425 Too Early",
  ],
  kind: "concept",
  category: "request-path",
  summary:
    "클라이언트와 서버가 암호 방식과 세션 키를 합의하는 과정으로 TLS 1.3은 이를 1-RTT로 줄였습니다",
  description:
    "TLS 핸드셰이크는 TCP 연결이 맺어진 뒤 프로토콜 버전과 암호 방식을 정하고, 서버를 인증하고, 공유 키를 만듭니다. TLS 1.2의 전체 핸드셰이크는 왕복 두 번, TLS 1.3은 한 번입니다. 세션을 재개하면 인증서를 건너뛰고, TLS 1.3의 0-RTT는 첫 메시지에 요청을 싣는 대신 재전송될 수 있습니다.",
  tags: ["nginx", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/tls-handshake/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/tls-handshake/TlsHandshakeStory").then(
      (m) => m.TlsHandshakeStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/tls-handshake/TlsHandshakeThumbnail").then(
      (m) => m.TlsHandshakeThumbnail,
    ),
  sources: [
    {
      fileName: "handshake.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/tls-handshake/handshake.ts?raw"),
    },
    {
      fileName: "tlsclient.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/tls-handshake/tlsclient.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx",
      language: "config",
      load: () => import("@/snippets/tls-handshake/nginx.conf?raw"),
    },
  ],
};
