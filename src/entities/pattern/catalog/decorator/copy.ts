import type { Locale } from "@/shared/i18n/locale";

/** Words on the decorator scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "HTTP 클라이언트에 로깅, 지표, 재시도, 인증을 붙이는 두 방법",
    thumbTitle:
      "기능 조합마다 타입을 만들면 3개 기능에 7개, 4개 기능에 15개가 되고, 데코레이터는 기능마다 한 겹만 늘어나는 모습",
    features: (list: string) => `기능: ${list}`,
    addFeature: "+ Metrics",
    comboSummary: (types: number, sites: number) =>
      `타입 ${types}개, 기능마다 ${sites}곳에 같은 코드`,
    explodeSummary: (before: number, after: number, lines: number) =>
      `타입 ${before}개 -> ${after}개, ${lines}줄`,
    base: "Transport (API)",
    request: "요청",
    wrapSummary: (types: number) => `데코레이터 타입 ${types}개로 모든 조합`,
    logRows: ["Logging > Auth", "Auth > Logging"],
    metricsRows: ["Metrics > Retry", "Retry > Metrics"],
    leaks: (n: number, calls: number) => `토큰이 찍힌 로그 ${n}/${calls}줄`,
    counted: (n: number, attempts: number) => `센 요청 ${n} (시도 ${attempts})`,
    timeoutRows: ["Timeout > Retry", "Retry > Timeout"],
    budget: "100 ms",
    timeoutResult: (attempts: number, ok: boolean, ms: number) =>
      `${attempts}회 시도, ${ok ? "200 OK" : "deadline 오류"}, ${ms} ms`,
    passTitle: "아무것도 안 하는 층 N개",
    layers: (n: number) => `${n}층`,
    eachTitle: "lab의 데코레이터 하나씩",
    stack: "4개 전부",
    ns: (ns: number) => `${ns} ns`,
    allocs: (n: number) => `할당 ${n}`,
    benchSummary: (perLayer: number) => `통과만 하는 층 하나에 ${perLayer} ns, 할당 0`,
  },
  en: {
    title: "Two ways to give an HTTP client logging, metrics, retry and auth",
    thumbTitle:
      "A type per combination of features makes 7 types for three features and 15 for four, while decorators add one layer per feature",
    features: (list: string) => `features: ${list}`,
    addFeature: "+ Metrics",
    comboSummary: (types: number, sites: number) =>
      `${types} types, the same code in ${sites} places per feature`,
    explodeSummary: (before: number, after: number, lines: number) =>
      `${before} -> ${after} types, ${lines} lines`,
    base: "Transport (API)",
    request: "request",
    wrapSummary: (types: number) => `${types} decorator types cover every combination`,
    logRows: ["Logging > Auth", "Auth > Logging"],
    metricsRows: ["Metrics > Retry", "Retry > Metrics"],
    leaks: (n: number, calls: number) => `token in ${n}/${calls} log lines`,
    counted: (n: number, attempts: number) => `counted ${n} (attempts ${attempts})`,
    timeoutRows: ["Timeout > Retry", "Retry > Timeout"],
    budget: "100 ms",
    timeoutResult: (attempts: number, ok: boolean, ms: number) =>
      `${attempts} ${attempts === 1 ? "attempt" : "attempts"}, ${ok ? "200 OK" : "deadline error"}, ${ms} ms`,
    passTitle: "N layers that only forward",
    layers: (n: number) => `${n} ${n === 1 ? "layer" : "layers"}`,
    eachTitle: "each lab decorator alone",
    stack: "all four",
    ns: (ns: number) => `${ns} ns`,
    allocs: (n: number) => `allocs ${n}`,
    benchSummary: (perLayer: number) => `${perLayer} ns per forwarding layer, 0 allocs`,
  },
} as const satisfies Record<Locale, unknown>;
