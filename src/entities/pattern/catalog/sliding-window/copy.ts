import type { Locale } from "@/shared/i18n/locale";

/** Words on the sliding window scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "슬라이딩 윈도 시뮬레이션",
    algorithms: {
      fixed: "고정 윈도",
      log: "슬라이딩 윈도 로그",
      counter: "슬라이딩 윈도 카운터",
      sub: "하위 창 카운터 (10개)",
    },
    short: { fixed: "고정", log: "로그", counter: "카운터", sub: "하위 창" },
    counted: (text: string) => `센 수 ${text}`,
    rate: {
      idle: "요청 없음",
      under: (rps: number) => `평소 ${rps}/s`,
      burst: (rps: number) => `경계에 걸친 몰림 ${rps}/s`,
      edge: (rps: number) => `창 끝에 몰림 ${rps}/s`,
      over: (rps: number) => `한도 초과 ${rps}/s`,
    },
    peak: (parts: string) => `1초 최대 통과: ${parts}`,
    part: (name: string, value: number) => `${name} ${value}`,
  },
  en: {
    title: "Sliding window simulation",
    algorithms: {
      fixed: "Fixed window",
      log: "Sliding window log",
      counter: "Sliding window counter",
      sub: "Sub-window counter (10)",
    },
    short: { fixed: "fixed", log: "log", counter: "counter", sub: "sub-window" },
    counted: (text: string) => `counted ${text}`,
    rate: {
      idle: "no requests",
      under: (rps: number) => `normal ${rps}/s`,
      burst: (rps: number) => `burst across a boundary ${rps}/s`,
      edge: (rps: number) => `burst at a window's end ${rps}/s`,
      over: (rps: number) => `over the limit ${rps}/s`,
    },
    peak: (parts: string) => `most passed in 1 s: ${parts}`,
    part: (name: string, value: number) => `${name} ${value}`,
  },
} as const satisfies Record<Locale, unknown>;
