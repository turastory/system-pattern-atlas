import type { Locale } from "@/shared/i18n/locale";

/** Words on the thundering herd stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "썬더링 허드 시뮬레이션",
    hosts: (count: number) => `호스트 ${count}`,
    service: (perSecond: number) => `서비스 ${perSecond}/s`,
    queue: (length: number, limit: number) => `대기열 ${length}/${limit}`,
    status: {
      herd: "몰림",
      failed: (count: number) => `끝, ${count}건 503`,
      done: (time: string) => `끝, 정각 뒤 ${time}에 모두 성공`,
    },
    perSecond: (count: number) => `${count}/s`,
    story: {
      waiting: "정각 대기",
      calling: "호출 중",
      served: (count: number) => `성공 ${count}`,
      rejected: (count: number) => `503 ${count}`,
      sameDelay: (count: number, hosts: number) => `지난 정각과 같은 지연 ${count}/${hosts}`,
    },
  },
  en: {
    title: "Thundering herd simulation",
    hosts: (count: number) => `${count} hosts`,
    service: (perSecond: number) => `Service ${perSecond}/s`,
    queue: (length: number, limit: number) => `queue ${length}/${limit}`,
    status: {
      herd: "herd",
      failed: (count: number) => `done, ${count} got 503`,
      done: (time: string) => `done, all succeeded ${time} after the hour`,
    },
    perSecond: (count: number) => `${count}/s`,
    story: {
      waiting: "before the hour",
      calling: "calling",
      served: (count: number) => `ok ${count}`,
      rejected: (count: number) => `503 ${count}`,
      sameDelay: (count: number, hosts: number) => `same delay as last hour ${count}/${hosts}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
