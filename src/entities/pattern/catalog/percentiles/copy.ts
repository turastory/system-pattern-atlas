import type { Locale } from "@/shared/i18n/locale";

const ms = (value: number) => `${Math.round(value * 10) / 10}ms`;

/** Words on the percentiles scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "평균과 백분위수 시뮬레이션",
    latency: "지연",
    time: "도착 시각",
    mean: (value: number) => `평균 ${ms(value)}`,
    p99: (value: number) => `p99 ${ms(value)}`,
    stalled: "멈춤: 도착한 요청이 기다리는 중",
    flowing: "대부분 몇 ms 안에 응답",
    outcome: (meanMs: number, p50: number, p99: number) =>
      `평균 ${ms(meanMs)}, p50 ${ms(p50)}, p99 ${ms(p99)}`,
    percentileAxis: "백분위",
    marker: (label: string, value: number) => `${label} ${ms(value)}`,
    reading: "느린 순서로 갈수록 값이 커짐",
    readOutcome: "p90까지는 몇 ms, p99부터는 멈춤의 몫",
    merge: {
      title: "인스턴스 4대의 p99 합치기 (실측)",
      busy: "바쁜 인스턴스가 멈춤",
      quiet: "한가한 인스턴스가 멈춤",
      average: (value: number) => `p99 평균 ${ms(value)}`,
      merged: (value: number) => `합친 p99 ${ms(value)}`,
      outcome: "p99 평균은 두 경우 모두 약 209ms",
    },
    samples: {
      title: "창 크기별 p99 추정 범위 (실측)",
      size: (n: string) => `표본 ${n}개`,
      all: (value: number) => `전체 3만 건 p99 ${ms(value)}`,
      atMax: "p99.9 = 최댓값 (300/300)",
      outcome: "표본이 적을수록 p99가 크게 흔들림",
    },
    fanout: {
      title: "팬아웃 수에 따른 느린 요청 (실측)",
      header: (value: number) => `백엔드 p99 ${ms(value)}`,
      share: "백엔드 p99를 넘긴 요청 (눈금: 1-0.99^n)",
      p50: "사용자 p50",
      outcome: "n=100에서 사용자 p50이 백엔드 p99를 넘김",
    },
  },
  en: {
    title: "Mean and percentiles simulation",
    latency: "latency",
    time: "arrival time",
    mean: (value: number) => `mean ${ms(value)}`,
    p99: (value: number) => `p99 ${ms(value)}`,
    stalled: "paused: arrivals are waiting",
    flowing: "most answer within a few ms",
    outcome: (meanMs: number, p50: number, p99: number) =>
      `mean ${ms(meanMs)}, p50 ${ms(p50)}, p99 ${ms(p99)}`,
    percentileAxis: "percentile",
    marker: (label: string, value: number) => `${label} ${ms(value)}`,
    reading: "slower requests further right",
    readOutcome: "a few ms up to p90; from p99 on, the pause",
    merge: {
      title: "Merging the p99 of 4 instances (recorded)",
      busy: "busy instance pauses",
      quiet: "quiet instance pauses",
      average: (value: number) => `avg of p99 ${ms(value)}`,
      merged: (value: number) => `merged p99 ${ms(value)}`,
      outcome: "The average of p99s is about 209 ms both times",
    },
    samples: {
      title: "Range of p99 estimates by window size (recorded)",
      size: (n: string) => `${n} samples`,
      all: (value: number) => `p99 of all 30,000: ${ms(value)}`,
      atMax: "p99.9 = max (300 of 300)",
      outcome: "The fewer samples, the more p99 jumps",
    },
    fanout: {
      title: "Slow user requests by fan-out (recorded)",
      header: (value: number) => `backend p99 ${ms(value)}`,
      share: "requests over backend p99 (tick: 1-0.99^n)",
      p50: "user p50",
      outcome: "At n=100 user p50 passes the backend p99",
    },
  },
} as const satisfies Record<Locale, unknown>;
