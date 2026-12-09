import type { Locale } from "@/shared/i18n/locale";

const fixed = (value: number, digits: number) => value.toFixed(digits);

/** Words on the littles-law scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    thumbTitle: "부하를 올려도 측정한 평균 요청 수 L과 λW가 같은 자리에서 만나는 모습",
    area: {
      title: "요청 3개가 4초 동안 머문 시간과 시스템 안 요청 수 그래프 (만든 예)",
      inSystem: "시스템 안 요청 수",
      seconds: (t: number) => `${t}초`,
      running: (t: number, area: number) => `t = ${fixed(t, 1)}초, 넓이 ${fixed(area, 1)}`,
      result: "넓이 5 요청-초: L = 5/4, W = 5/3초, λ = 3/4",
    },
    sweep: {
      title: "워커 8개 서버에 부하를 올리며 잰 L과 λW (기록한 실행)",
      legendL: "L (측정)",
      legendLw: "λW",
      rate: (lambda: number) => `초당 ${fixed(lambda, 1)}건`,
      l: (value: number) => `L ${fixed(value, 2)}`,
      lw: (value: number) => `λW ${fixed(value, 2)}`,
      result: (pct: number) => `차이 ${fixed(pct, 2)}% 이하`,
    },
    pool: {
      title: "초당 300건을 워커 수만 바꿔 보낸 평균 체류 시간과 p99 (기록한 실행)",
      legendW: "평균 W",
      legendP99: "p99",
      workers: (n: number) => `워커 ${n}개`,
      p99: (ms: number) => (ms >= 1000 ? `p99 ${fixed(ms / 1000, 2)}초` : `p99 ${fixed(ms, 1)}ms`),
      tick: (ms: number) => (ms >= 1000 ? `${ms / 1000}초` : `${ms}ms`),
      result: "300 × 0.02초 = 바쁜 워커 6개",
    },
    unstable: {
      title: "워커 4개에 초당 300건: 처리 용량을 넘은 실행 (기록한 실행)",
      pairs: {
        rate: { a: "도착/초", b: "처리/초" },
        w: { a: "W 앞 3초", b: "W 뒤 3초" },
        l: { a: "L", b: "λW(전체)" },
      },
      value: (kind: "rate" | "w" | "l", v: number) =>
        kind === "w" ? `${fixed(v / 1000, 2)}초` : fixed(v, 1),
      result: (n: number) => `6초 끝에 서버 안 ${n}건`,
    },
    tail: {
      title: "워커 8개 서버의 평균 체류 시간과 p99 (기록한 실행)",
      legendW: "평균 W",
      legendP99: "p99",
      rate: (lambda: number) => `초당 ${fixed(lambda, 1)}건`,
      ms: (value: number) => `${fixed(value, 1)}ms`,
      result: (w: number, p99: number) => `평균 ×${fixed(w, 2)}, p99 ×${fixed(p99, 2)}`,
    },
  },
  en: {
    thumbTitle:
      "As load rises, the measured mean number of requests L and λW meet at the same point",
    area: {
      title: "Three requests over 4 s and the number in the system (constructed example)",
      inSystem: "number in system",
      seconds: (t: number) => `${t} s`,
      running: (t: number, area: number) => `t = ${fixed(t, 1)} s, area ${fixed(area, 1)}`,
      result: "area 5 request-s: L = 5/4, W = 5/3 s, λ = 3/4",
    },
    sweep: {
      title: "L and λW on an 8-worker server under rising load (recorded runs)",
      legendL: "L (measured)",
      legendLw: "λW",
      rate: (lambda: number) => `${fixed(lambda, 1)}/s`,
      l: (value: number) => `L ${fixed(value, 2)}`,
      lw: (value: number) => `λW ${fixed(value, 2)}`,
      result: (pct: number) => `within ${fixed(pct, 2)}%`,
    },
    pool: {
      title: "Mean time in the server and p99 at 300/s on each pool size (recorded runs)",
      legendW: "mean W",
      legendP99: "p99",
      workers: (n: number) => `${n} workers`,
      p99: (ms: number) => (ms >= 1000 ? `p99 ${fixed(ms / 1000, 2)} s` : `p99 ${fixed(ms, 1)} ms`),
      tick: (ms: number) => (ms >= 1000 ? `${ms / 1000} s` : `${ms} ms`),
      result: "300 × 0.02 s = 6 busy workers",
    },
    unstable: {
      title: "300/s on 4 workers: a run past capacity (recorded run)",
      pairs: {
        rate: { a: "arrivals/s", b: "completed/s" },
        w: { a: "W first 3 s", b: "W last 3 s" },
        l: { a: "L", b: "λW (all)" },
      },
      value: (kind: "rate" | "w" | "l", v: number) =>
        kind === "w" ? `${fixed(v / 1000, 2)} s` : fixed(v, 1),
      result: (n: number) => `${n} still inside after 6 s`,
    },
    tail: {
      title: "Mean time in the server and p99 on 8 workers (recorded runs)",
      legendW: "mean W",
      legendP99: "p99",
      rate: (lambda: number) => `${fixed(lambda, 1)}/s`,
      ms: (value: number) => `${fixed(value, 1)} ms`,
      result: (w: number, p99: number) => `mean ×${fixed(w, 2)}, p99 ×${fixed(p99, 2)}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
