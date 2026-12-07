import type { Locale } from "@/shared/i18n/locale";

/** Words on the L4/L7 scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "L4와 L7 로드 밸런서 시뮬레이션",
    client: (n: number) => `클라이언트 ${n}`,
    lb: { l4: "L4", l7: "L7" },
    lbSub: { l4: "tcp_proxy", l7: "HTTP" },
    header: {
      short: "요청마다 새 TCP 연결",
      keep: "클라이언트마다 연결 1개 유지",
      fail: "c가 503으로 응답, 5xx 재시도 2번",
    },
    conns: (n: number) => `연결 ${n}`,
    count: (n: number, failed: number) => (failed > 0 ? `${n}건, 실패 ${failed}` : `${n}건`),
    caption: {
      connect: "연결이 열릴 때 백엔드 결정",
      pinned: "같은 연결의 요청은 같은 백엔드로",
      perRequest: "요청마다 백엔드 결정",
      retry: "503을 보고 다른 백엔드로 재시도",
    },
    outcome: (share: number, failed: number) =>
      failed > 0 ? `실패 ${failed}건` : `가장 많은 백엔드 ${share}%`,
    address: {
      title: "백엔드가 본 클라이언트 주소, 기록한 실행",
      rows: {
        l4: "L4",
        pp: "L4 + PROXY",
        l7: "L7",
      },
      peer: "출발지",
      lb: "Envoy",
      client: "클라이언트",
      none: "없음",
      outcome: "PROXY 헤더나 XFF가 있어야 클라이언트가 보임",
    },
    thumb: { l4: "L4", l7: "L7" },
  },
  en: {
    title: "L4 and L7 load balancer simulation",
    client: (n: number) => `client ${n}`,
    lb: { l4: "L4", l7: "L7" },
    lbSub: { l4: "tcp_proxy", l7: "HTTP" },
    header: {
      short: "a new TCP connection per request",
      keep: "one kept connection per client",
      fail: "c answers 503; 5xx retried twice",
    },
    conns: (n: number) => (n === 1 ? "1 conn" : `${n} conns`),
    count: (n: number, failed: number) => (failed > 0 ? `${n}, ${failed} failed` : `${n}`),
    caption: {
      connect: "backend chosen when the connection opens",
      pinned: "a connection's requests share a backend",
      perRequest: "backend chosen per request",
      retry: "503 seen, retried on another backend",
    },
    outcome: (share: number, failed: number) =>
      failed > 0 ? `${failed} failed` : `busiest backend ${share}%`,
    address: {
      title: "Client address the backend saw, recorded runs",
      rows: {
        l4: "L4",
        pp: "L4 + PROXY",
        l7: "L7",
      },
      peer: "source",
      lb: "Envoy",
      client: "client",
      none: "none",
      outcome: "Only a PROXY header or XFF shows the client",
    },
    thumb: { l4: "L4", l7: "L7" },
  },
} as const satisfies Record<Locale, unknown>;
