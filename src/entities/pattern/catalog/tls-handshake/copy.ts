import type { Locale } from "@/shared/i18n/locale";

/** Words on the TLS handshake scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "TLS 핸드셰이크 시뮬레이션",
    client: "클라이언트",
    server: "서버",
    sends: (side: "client" | "server", what: string) =>
      side === "client" ? `클라이언트가 ${what} 보냄` : `서버가 ${what} 보냄`,
    outcome: {
      full12: (ms: number) => `TLS 1.2: 첫 응답 ${ms} ms, 왕복 4번`,
      full13: (ms: number) => `TLS 1.3: 첫 응답 ${ms} ms, 왕복 3번`,
      resumed13: (ms: number) => `재개: 인증서 없이 첫 응답 ${ms} ms`,
      replay: "같은 early data에 두 번 200",
    },
    legend: { tcp: "TCP", tls: "TLS", data: "요청과 응답" },
    run: {
      title: "기록한 실행: 첫 응답까지 (중앙값)",
      header: "nginx 1.30.8, curl, 왕복 50 ms",
      rows: {
        "tls2-new": "TLS 1.2 새 연결",
        "tls3-new": "TLS 1.3 새 연결",
        "tls2-resumed": "TLS 1.2 재개",
        "tls3-resumed": "TLS 1.3 재개",
        keepalive: "연결 재사용",
      },
      outcome: "재사용한 연결은 왕복 1번",
    },
  },
  en: {
    title: "TLS handshake simulation",
    client: "Client",
    server: "Server",
    sends: (side: "client" | "server", what: string) =>
      side === "client" ? `client sends ${what}` : `server sends ${what}`,
    outcome: {
      full12: (ms: number) => `TLS 1.2: first byte ${ms} ms, 4 round trips`,
      full13: (ms: number) => `TLS 1.3: first byte ${ms} ms, 3 round trips`,
      resumed13: (ms: number) => `Resumed: no certificate, first byte ${ms} ms`,
      replay: "200 twice for the same early data",
    },
    legend: { tcp: "TCP", tls: "TLS", data: "request and response" },
    run: {
      title: "Recorded run: time to first byte (median)",
      header: "nginx 1.30.8, curl, 50 ms round trip",
      rows: {
        "tls2-new": "TLS 1.2 new",
        "tls3-new": "TLS 1.3 new",
        "tls2-resumed": "TLS 1.2 resumed",
        "tls3-resumed": "TLS 1.3 resumed",
        keepalive: "Reused connection",
      },
      outcome: "A reused connection takes 1 round trip",
    },
  },
} as const satisfies Record<Locale, unknown>;
