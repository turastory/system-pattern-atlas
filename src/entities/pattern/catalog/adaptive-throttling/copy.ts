import type { RowLabel } from "@/entities/pattern/catalog/adaptive-throttling/story";
import type { Locale } from "@/shared/i18n/locale";

const seconds = (ms: number) => (ms / 1000).toFixed(2);

/** Words on the adaptive throttling scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "클라이언트 적응형 스로틀링 시뮬레이션",
    client: "클라이언트",
    backend: "백엔드",
    rows: {
      none: "스로틀링 없음",
      k2: "K = 2",
      k11: "K = 1.1",
    } satisfies Record<RowLabel, string>,
    /** Row names in the ending line. */
    short: {
      none: "스로틀링 없음",
      k2: "K = 2",
      k11: "K = 1.1",
    } satisfies Record<RowLabel, string>,
    p: (p: number) => `p ${p.toFixed(2)}`,
    dropped: (rps: number) => `버림 ${rps}/s`,
    rejected: (rps: number) => `거절 ${rps}/s`,
    accepted: (rps: number) => `처리 ${rps}/s`,
    acceptChart: "백엔드 처리/s",
    rejectChart: "백엔드 거절/s",
    sending: (rps: number, capacity: number) => `초당 ${rps}건 보냄, 백엔드 용량 ${capacity}/s`,
    rates: (name: string, accepted: number, rejected: number) =>
      `${name}: 처리 ${accepted}, 거절 ${rejected}`,
    recovered: (name: string, ms: number) => `${name}: ${seconds(ms)}초 만에 회복`,
    notYet: (name: string, rps: number) => `${name}: 아직 ${rps}/s`,
  },
  en: {
    title: "Client-side adaptive throttling simulation",
    client: "Client",
    backend: "Backend",
    rows: {
      none: "no throttling",
      k2: "K = 2",
      k11: "K = 1.1",
    } satisfies Record<RowLabel, string>,
    /** Row names in the ending line, short enough to fit the scene's width. */
    short: {
      none: "none",
      k2: "K = 2",
      k11: "K = 1.1",
    } satisfies Record<RowLabel, string>,
    p: (p: number) => `p ${p.toFixed(2)}`,
    dropped: (rps: number) => `dropped ${rps}/s`,
    rejected: (rps: number) => `rejected ${rps}/s`,
    accepted: (rps: number) => `accepted ${rps}/s`,
    acceptChart: "backend accepts/s",
    rejectChart: "backend rejects/s",
    sending: (rps: number, capacity: number) => `sending ${rps}/s, backend capacity ${capacity}/s`,
    rates: (name: string, accepted: number, rejected: number) =>
      `${name}: ${accepted} ok, ${rejected} rejected`,
    recovered: (name: string, ms: number) => `${name}: recovered in ${seconds(ms)} s`,
    notYet: (name: string, rps: number) => `${name}: still ${rps}/s`,
  },
} as const satisfies Record<Locale, unknown>;
