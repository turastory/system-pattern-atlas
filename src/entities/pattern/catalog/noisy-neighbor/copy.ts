import type { Locale } from "@/shared/i18n/locale";

/** Replies under a second in ms, longer ones in seconds. */
const latency = (ms: number) => (ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`);

/** Words on the noisy neighbor stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "시끄러운 이웃 시뮬레이션",
    server: "API 서버",
    latency,
    status: {
      steady: (seconds: string) => `tenant-a 급증까지 ${seconds}`,
      spreading: "다른 테넌트도 느려짐",
      contained: "tenant-a만 대기",
    },
    story: {
      at: (seconds: string) => `${seconds}초`,
      neighborWait: "이웃 최대 대기",
      neighbor429: "이웃 429",
      noisy429: "tenant-a 429",
    },
  },
  en: {
    title: "Noisy neighbor simulation",
    server: "API server",
    latency,
    status: {
      steady: (seconds: string) => `tenant-a surges in ${seconds}`,
      spreading: "neighbours slowed too",
      contained: "only tenant-a waits",
    },
    story: {
      at: (seconds: string) => `${seconds} s`,
      neighborWait: "Neighbors' max wait",
      neighbor429: "Neighbors' 429s",
      noisy429: "tenant-a 429s",
    },
  },
} as const satisfies Record<Locale, unknown>;
