import type { JitterKind } from "@/entities/pattern/catalog/jitter/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the jitter stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "지터 시뮬레이션",
    clients: (count: number) => `클라이언트 ${count}`,
    server: (perSecond: number) => `서버 ${perSecond}/s`,
    left: (count: number) => `남은 ${count}`,
    allDone: (time: string) => `모두 성공 ${time}`,
    binsTitle: (bin: string) => `${bin}마다 서버에 도착한 재시도`,
    kindName: {
      none: "지터 없음",
      full: "Full jitter",
      equal: "Equal jitter",
      decorrelated: "Decorrelated jitter",
      randomized: "Resilience4j 무작위 대기",
    } satisfies Record<JitterKind, string>,
    story: {
      attempts: (count: number) => `받은 시도 ${count}`,
      outcome: (attempts: number, time: string) => `시도 ${attempts}, 모두 성공 ${time}`,
    },
  },
  en: {
    title: "Jitter simulation",
    clients: (count: number) => `${count} clients`,
    server: (perSecond: number) => `Server ${perSecond}/s`,
    left: (count: number) => `${count} left`,
    allDone: (time: string) => `all done ${time}`,
    binsTitle: (bin: string) => `Retries reaching the server per ${bin}`,
    kindName: {
      none: "No jitter",
      full: "Full jitter",
      equal: "Equal jitter",
      decorrelated: "Decorrelated jitter",
      randomized: "Resilience4j randomized wait",
    } satisfies Record<JitterKind, string>,
    story: {
      attempts: (count: number) => `attempts received ${count}`,
      outcome: (attempts: number, time: string) => `${attempts} attempts, all done ${time}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
