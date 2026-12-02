import type { Locale } from "@/shared/i18n/locale";

/** Words on the rate limiting stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "레이트 리밋 시뮬레이션",
    algorithms: {
      "token-bucket": "토큰 버킷",
      "fixed-window": "고정 윈도",
      "sliding-window": "슬라이딩 윈도 카운터",
    },
    client: "클라이언트",
    perSecond: (value: number) => `${value}/s`,
    tokens: "토큰",
    counted: "센 요청",
    story: {
      row: (instance: number | null, name: string) =>
        instance === null ? name : `Envoy ${instance}, ${name}`,
      short: {
        "token-bucket": "토큰 버킷",
        "fixed-window": "고정 윈도",
        "sliding-window": "슬라이딩",
      },
      passedLastSecond: (n: number) => `1초 통과 ${n}`,
      now: "지금",
      ago: "3초 전",
      under: (rps: number) => `평소 ${rps}/s`,
      burst: (rps: number) => `경계에 걸친 몰림 ${rps}/s`,
      over: (rps: number) => `한도 초과 ${rps}/s`,
      split: (rps: number, instances: number) => `${rps}/s를 Envoy ${instances}개에 나눔`,
      burstOutcome: (parts: string) => `몰림 통과: ${parts}`,
      tally: (name: string, allowed: number, sent: number) => `${name} ${allowed}/${sent}`,
      lastSecond: (allowed: number, rejected: number) => `1초 통과 ${allowed}, 429 ${rejected}`,
    },
  },
  en: {
    title: "Rate limiting simulation",
    algorithms: {
      "token-bucket": "Token bucket",
      "fixed-window": "Fixed window",
      "sliding-window": "Sliding window counter",
    },
    client: "Client",
    perSecond: (value: number) => `${value}/s`,
    tokens: "tokens",
    counted: "counted",
    story: {
      row: (instance: number | null, name: string) =>
        instance === null ? name : `Envoy ${instance}, ${name}`,
      short: {
        "token-bucket": "token bucket",
        "fixed-window": "fixed",
        "sliding-window": "sliding",
      },
      passedLastSecond: (n: number) => `passed, last 1 s: ${n}`,
      now: "now",
      ago: "3 s ago",
      under: (rps: number) => `normal ${rps}/s`,
      burst: (rps: number) => `burst across a boundary ${rps}/s`,
      over: (rps: number) => `over the limit ${rps}/s`,
      split: (rps: number, instances: number) => `${rps}/s split over ${instances} Envoys`,
      burstOutcome: (parts: string) => `burst passed: ${parts}`,
      tally: (name: string, allowed: number, sent: number) => `${name} ${allowed}/${sent}`,
      lastSecond: (allowed: number, rejected: number) =>
        `passed in the last 1 s: ${allowed}, 429: ${rejected}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
