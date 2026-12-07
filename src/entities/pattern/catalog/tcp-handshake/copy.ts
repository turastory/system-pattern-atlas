import type { Locale } from "@/shared/i18n/locale";

/** Words on the TCP handshake scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "TCP 핸드셰이크 시뮬레이션",
    client: "클라이언트",
    server: "서버",
    ms: (value: number) => `${value} ms`,
    sends: (side: "client" | "server", what: string) =>
      side === "client" ? `클라이언트가 ${what} 보냄` : `서버가 ${what} 보냄`,
    handshakeOutcome: (connect: number, response: number) =>
      `connect() ${connect} ms, 응답 ${response} ms`,
    reuse: {
      newConnection: "매번 새 연결",
      reused: "연결 재사용",
      handshake: "핸드셰이크",
      request: "요청과 응답",
      total: (count: number) => `요청 ${count}개`,
    },
    timeWait: {
      title: "클라이언트 TIME_WAIT 소켓",
      counter: (n: number) => `TIME_WAIT ${n}`,
      clock: (seconds: number) => `${seconds}초`,
      closing: (n: number) => `연결 ${n}개를 열고 닫는 중`,
      waiting: "닫은 연결이 60초 동안 남음",
      outcome: "60초가 지나야 사라짐",
    },
    queue: {
      title: "accept() 3초 멈춤, 50 ms마다 새 연결",
      stall: "accept() 멈춤",
      queued: "연결됨, accept 큐에서 대기",
      retrying: "SYN 재전송 대기",
      outcome: (overflows: number) => `ListenOverflows ${overflows}`,
    },
    syn: {
      title: "accept() 9초 멈춤, 연결 3개",
      stall: "accept() 멈춤",
      row: (index: number) => `연결 ${index}`,
      outcome: "SYN 재전송: 1초 간격 다음 2배씩",
    },
  },
  en: {
    title: "TCP handshake simulation",
    client: "Client",
    server: "Server",
    ms: (value: number) => `${value} ms`,
    sends: (side: "client" | "server", what: string) =>
      side === "client" ? `client sends ${what}` : `server sends ${what}`,
    handshakeOutcome: (connect: number, response: number) =>
      `connect() ${connect} ms, response ${response} ms`,
    reuse: {
      newConnection: "New connection each time",
      reused: "Connection reused",
      handshake: "handshake",
      request: "request and response",
      total: (count: number) => `${count} requests`,
    },
    timeWait: {
      title: "Client sockets in TIME_WAIT",
      counter: (n: number) => `TIME_WAIT ${n}`,
      clock: (seconds: number) => `${seconds} s`,
      closing: (n: number) => `opening and closing ${n} connections`,
      waiting: "closed connections stay 60 s",
      outcome: "gone only after 60 s",
    },
    queue: {
      title: "accept() paused 3 s, a connection every 50 ms",
      stall: "accept() paused",
      queued: "connected, waiting in the accept queue",
      retrying: "waiting to resend SYN",
      outcome: (overflows: number) => `ListenOverflows ${overflows}`,
    },
    syn: {
      title: "accept() paused 9 s, three connections",
      stall: "accept() paused",
      row: (index: number) => `conn ${index}`,
      outcome: "SYN resent 1 s apart, then doubling",
    },
  },
} as const satisfies Record<Locale, unknown>;
