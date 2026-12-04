import type { Locale } from "@/shared/i18n/locale";

/** Words on the Lamport clock scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "램포트 시계 시뮬레이션",
    phone: "전화",
    order: "전체 순서",
    caption: {
      local: (process: string, id: string) => `${process} 사건 ${id}`,
      send: (process: string, message: string) => `${process}에서 ${message} 보냄`,
      jump: (process: string, before: number, sent: number, stamp: number) =>
        `${process} 받음: max(${before}, ${sent})+1 = ${stamp}`,
      late: (process: string, received: number, sent: number) =>
        `${process} 받음: ${received} < 보낸 시각 ${sent}`,
      receive: (process: string) => `${process} 받음`,
    },
    outcome: {
      backwards: "받은 시각이 보낸 시각보다 이름",
      chain: "메시지로 이어진 사건만 순서가 있음",
      concurrent: (a: string, b: string) => `${a}와 ${b}는 서로 모르는 동시 사건`,
      ordered: "받을 때마다 보낸 값보다 커짐",
      looksOrdered: (a: string, sa: number, b: string, sb: number) =>
        `${a}=${sa} < ${b}=${sb}, 그래도 동시`,
      total: "동점은 프로세스 이름으로 정렬",
      flipped: "B가 A보다 앞에 정렬됨",
    },
    mongo: {
      title: "MongoDB 클러스터 시간 실행 기록",
      header: "MongoDB 8.0.38, maxAcceptableLogicalClockDriftSecs 86400",
      columns: { step: "명령", time: "멤버의 클러스터 시간" },
      steps: {
        "1": "ping",
        "2": "insert",
        "3": "insert, 1시간 앞선 시각을 받음",
        "4": "insert, 새 연결",
        "5": "insert, 2일 앞선 시각을 받음",
        "6": "ping",
      } as Record<string, string>,
      time: (offset: number, i: number) => `벽시계${offset >= 0 ? "+" : ""}${offset}s, i=${i}`,
      rejected: "거부: 벽시계와 너무 멂",
      outcome: "받은 시각을 넘겨 이어 세고, 한도 밖은 거부",
    },
  },
  en: {
    title: "Lamport clock simulation",
    phone: "phone",
    order: "total order",
    caption: {
      local: (process: string, id: string) => `${process} event ${id}`,
      send: (process: string, message: string) => `${process} sends ${message}`,
      jump: (process: string, before: number, sent: number, stamp: number) =>
        `${process} receives: max(${before}, ${sent})+1 = ${stamp}`,
      late: (process: string, received: number, sent: number) =>
        `${process} receives: ${received} < sent at ${sent}`,
      receive: (process: string) => `${process} receives`,
    },
    outcome: {
      backwards: "Received before it was sent",
      chain: "Only events linked by messages are ordered",
      concurrent: (a: string, b: string) => `${a} and ${b} are concurrent`,
      ordered: "Every receive counts past its send",
      looksOrdered: (a: string, sa: number, b: string, sb: number) =>
        `${a}=${sa} < ${b}=${sb}, still concurrent`,
      total: "Ties broken by process name",
      flipped: "B is ordered before A",
    },
    mongo: {
      title: "MongoDB cluster time run",
      header: "MongoDB 8.0.38, maxAcceptableLogicalClockDriftSecs 86400",
      columns: { step: "command", time: "member's cluster time" },
      steps: {
        "1": "ping",
        "2": "insert",
        "3": "insert, time 1 h ahead",
        "4": "insert, new connection",
        "5": "insert, time 2 days ahead",
        "6": "ping",
      } as Record<string, string>,
      time: (offset: number, i: number) => `wall${offset >= 0 ? "+" : ""}${offset}s, i=${i}`,
      rejected: "rejected: too far ahead",
      outcome: "Counts on past the time it received; refuses one past the limit",
    },
  },
} as const satisfies Record<Locale, unknown>;
