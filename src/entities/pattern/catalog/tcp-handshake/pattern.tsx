import type { Pattern } from "@/entities/pattern/model/pattern";

export const tcpHandshakePattern: Pattern = {
  slug: "tcp-handshake",
  name: "TCP Handshake",
  nameKo: "TCP 핸드셰이크",
  aliases: [
    "3-way handshake",
    "three-way handshake",
    "3방향 핸드셰이크",
    "SYN",
    "SYN-ACK",
    "connect()",
    "somaxconn",
    "listen backlog",
    "accept queue",
    "TIME_WAIT",
    "tcp_syn_retries",
  ],
  kind: "concept",
  category: "request-path",
  summary: "연결 전에 SYN, SYN-ACK, ACK 세 번을 주고받습니다",
  description:
    "TCP 연결은 SYN, SYN-ACK, ACK를 주고받는 3방향 핸드셰이크로 맺어집니다. 클라이언트는 SYN-ACK을 받아야 데이터를 보낼 수 있으므로 새 연결은 요청 전에 왕복 한 번을 씁니다. 서버의 accept 큐가 가득 차면 SYN이 버려지고, 클라이언트는 1초 재전송 타임아웃 뒤에 다시 보냅니다. 연결을 먼저 닫은 쪽에는 TIME_WAIT 소켓이 남습니다.",
  tags: ["Linux sysctl", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/tcp-handshake/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/tcp-handshake/TcpHandshakeStory").then(
      (m) => m.TcpHandshakeStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/tcp-handshake/TcpHandshakeThumbnail").then(
      (m) => m.TcpHandshakeThumbnail,
    ),
  sources: [
    {
      fileName: "handshake.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/tcp-handshake/handshake.ts?raw"),
    },
    {
      fileName: "handshake.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/tcp-handshake/handshake.go?raw"),
    },
    {
      fileName: "sysctl.conf",
      role: "Linux sysctl",
      language: "config",
      load: () => import("@/snippets/tcp-handshake/sysctl.conf?raw"),
    },
  ],
};
