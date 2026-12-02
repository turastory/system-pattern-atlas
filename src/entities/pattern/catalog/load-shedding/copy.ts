import type { Locale } from "@/shared/i18n/locale";

/** Words on the load shedding stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "부하 차단 시뮬레이션",
    clients: "클라이언트",
    offered: "요청",
    perSecond: (value: number) => `${value}/s`,
    ms: (value: number | null) => (value === null ? "-" : `${value}ms`),
    goodput: "goodput",
    workers: (count: number) => `워커 ${count}`,
    waiting: (count: number) => `대기 ${count}`,
    shed: (rate: number) => `503 ${rate}/s`,
    status: {
      surge: (seconds: string) => `몰림 ${seconds}`,
      minRtt: "minRTT 측정",
    },
    goodputTitle: "goodput, 초당",
    story: {
      envoy: "Envoy",
      limit: (value: number) => `한도 ${value}`,
      capacity: "용량 ~160/s",
      seconds: (value: number) => `${value}s`,
      healthy: "정상",
      wasting: "클라이언트가 떠난 요청 처리 중",
      dropping: "오래 기다린 요청에 503",
      rejecting: "한도 넘는 요청에 503",
      outcome: (during: number, after: number) => `240/s 5초 goodput ${during}, 그 뒤 3초 ${after}`,
      minRttOutcome: (rejected: number, ok: number) => `503 ${rejected}, 성공 ${ok}`,
    },
  },
  en: {
    title: "Load shedding simulation",
    clients: "Clients",
    offered: "offered",
    perSecond: (value: number) => `${value}/s`,
    ms: (value: number | null) => (value === null ? "-" : `${value}ms`),
    goodput: "goodput",
    workers: (count: number) => `${count} workers`,
    waiting: (count: number) => `waiting ${count}`,
    shed: (rate: number) => `503 ${rate}/s`,
    status: {
      surge: (seconds: string) => `Surge ${seconds}`,
      minRtt: "Measuring minRTT",
    },
    goodputTitle: "goodput per second",
    story: {
      envoy: "Envoy",
      limit: (value: number) => `limit ${value}`,
      capacity: "capacity ~160/s",
      seconds: (value: number) => `${value}s`,
      healthy: "healthy",
      wasting: "working on requests whose clients left",
      dropping: "503 to requests that waited too long",
      rejecting: "503 to requests over the limit",
      outcome: (during: number, after: number) =>
        `goodput 5 s at 240/s ${during}, next 3 s ${after}`,
      minRttOutcome: (rejected: number, ok: number) => `503 ${rejected}, ok ${ok}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
