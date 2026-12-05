import type { Locale } from "@/shared/i18n/locale";

/** Words on the queue backlog scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "큐 적체 시뮬레이션",
    producer: "생산자",
    consumer: (count: number) => (count > 1 ? `소비자 ×${count}` : "소비자"),
    arrival: (rate: number) => `도착 ${rate}/s`,
    process: (rate: number) => `처리 ${rate}/s`,
    queue: (length: number) => `큐 ${length}건`,
    oldest: (age: string) => `가장 오래 기다린 ${age}s`,
    chart: "큐 길이",
    inSystem: "시스템 안 메시지 수",
    deadlineLine: "마감 1s 분량",
    little: (l: string, lambda: string, w: string, lw: string) =>
      `L ${l}, λ ${lambda}/s × W ${w}ms = ${lw}`,
    status: {
      burst: "몰림 중",
      draining: (since: string, length: number) => `몰림 끝난 지 ${since}s, 큐 ${length}건`,
      recovered: (after: string) => `몰림 끝나고 ${after}s 만에 회복`,
      stillBehind: (left: string) => `회복까지 약 ${left}s 더`,
      outcome: (late: number, dropped: number) => `늦은 처리 ${late}, 버림 ${dropped}`,
    },
  },
  en: {
    title: "Queue backlog simulation",
    producer: "Producer",
    consumer: (count: number) => (count > 1 ? `Consumer ×${count}` : "Consumer"),
    arrival: (rate: number) => `in ${rate}/s`,
    process: (rate: number) => `out ${rate}/s`,
    queue: (length: number) => `queue ${length}`,
    oldest: (age: string) => `oldest waited ${age}s`,
    chart: "queue length",
    inSystem: "messages in the system",
    deadlineLine: "1 s deadline's worth",
    little: (l: string, lambda: string, w: string, lw: string) =>
      `L ${l}, λ ${lambda}/s × W ${w}ms = ${lw}`,
    status: {
      burst: "burst",
      draining: (since: string, length: number) => `${since}s after the burst, queue ${length}`,
      recovered: (after: string) => `recovered ${after}s after the burst`,
      stillBehind: (left: string) => `about ${left}s more to recover`,
      outcome: (late: number, dropped: number) => `late ${late}, dropped ${dropped}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
