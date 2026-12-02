import type { Locale } from "@/shared/i18n/locale";

/** Words on the bulkhead stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "벌크헤드 시뮬레이션",
    service: "서비스",
    rejectedCount: (count: number) => `거절 ${count}`,
    waiting: (count: number) => `대기 ${count}`,
    status: { slow: (seconds: string) => `inventory 느림 ${seconds}` },
    story: {
      pool: (name: string, size: number) => `${name} ${size}`,
      sharedPool: "공용 풀",
      healthy: "정상",
      sharedRejecting: "풀이 가득 차 pricing도 거절",
      waitingBehind: "pricing이 허가를 기다림",
      ownRejecting: "inventory만 거절",
      stillFull: "inventory 빨라짐, 풀은 아직 가득",
      outcome: (pricing: number, inventory: number) =>
        `pricing 거절 ${pricing}, inventory 거절 ${inventory}`,
    },
  },
  en: {
    title: "Bulkhead simulation",
    service: "Service",
    rejectedCount: (count: number) => `rejected ${count}`,
    waiting: (count: number) => `waiting ${count}`,
    status: { slow: (seconds: string) => `inventory slow ${seconds}` },
    story: {
      pool: (name: string, size: number) => `${name} ${size}`,
      sharedPool: "shared pool",
      healthy: "healthy",
      sharedRejecting: "pool full, pricing rejected too",
      waitingBehind: "pricing waits for a permit",
      ownRejecting: "only inventory rejected",
      stillFull: "inventory fast again, pool still full",
      outcome: (pricing: number, inventory: number) =>
        `pricing rejected ${pricing}, inventory rejected ${inventory}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
