import type { Locale } from "@/shared/i18n/locale";

/** Words on the graceful degradation stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "단계적 기능 축소 시뮬레이션",
    runs: { off: "모두 필수", on: "단계적 축소" },
    runSpec: { off: "timeout 2s", on: "nginx.conf" },
    answer: "응답",
    ms: (value: number | null) => (value === null ? "-" : `${value}ms`),
    status: { full: "전체", degraded: "축소", failed: "실패" },
    failed: (part: string) => `${part} 실패`,
    essential: "필수",
    optional: "부가",
    openCalls: (count: number) => `열린 호출 ${count}`,
    killed: "호출 안 함",
    copyAge: (age: string | null) => (age === null ? "사본 없음" : `사본 ${age}`),
    blocks: {
      cached: "캐시",
      stale: (age: string) => (age ? `${age} 전 사본` : "오래된 사본"),
      omitted: "빠짐",
    },
    steps: { request: "요청", fanOut: "호출", fallback: "대체", answer: "응답" },
    faultStatus: { slow: "느림", error: "오류" },
    stripTitle: (run: string) => `${run}: 페이지 결과, 0.5초마다`,
    legendFull: "전체",
    legendDegraded: "축소",
    legendFailed: "실패",
    legendFault: "장애 구간",
    modelSpec: "10 페이지/s",
    modelTip:
      "두 실행은 같은 페이지 요청을 받습니다. 페이지마다 product, reviews, recommendations를 동시에 부릅니다. 모두 필수 실행은 세 부분을 모두 필수로 보고 타임아웃 2초 하나만 씁니다. 단계적 축소 실행은 nginx.conf 설정을 따릅니다. 느린 의존성은 3초 뒤에 답합니다.",
    faultTitle: "장애",
    faultTip:
      "느림은 3초 뒤에 답하고, 오류는 평소 시간에 오류로 답합니다. 직접 바꾸면 예정된 장애는 멈춥니다.",
    faultOptions: { ok: "정상", slow: "느림", error: "오류" },
    reviewsTitle: "reviews (부가)",
    cacheValid: "새 사본 유지",
    cacheValidTip:
      "이 시간 동안은 호출하지 않고 캐시 사본을 그대로 씁니다. 0이면 캐시에 저장하지 않습니다.",
    useStale: "실패하면 오래된 사본",
    useStaleTip:
      "호출이 오류나 타임아웃으로 끝나면 시간이 지난 사본이라도 내줍니다. 끄면 리뷰를 뺍니다.",
    recsTitle: "recommendations (부가)",
    timeout: "타임아웃",
    timeoutTip: "이 시간 안에 답이 없으면 기다리지 않고 대체 응답으로 바꿉니다.",
    staticFallback: "고정 응답",
    staticFallbackTip: "실패하면 고정 목록 bestsellers를 내줍니다. 끄면 추천을 뺍니다.",
    killSwitch: "킬 스위치",
    killSwitchTip: "켜면 recommendations를 부르지 않고 바로 대체 응답을 씁니다.",
    story: {
      page: "페이지",
      spec: (essential: boolean, timeoutMs: number) =>
        `${essential ? "필수" : "부가"}, ${timeoutMs}ms`,
      allHealthy: "모두 정상",
      fault: (part: string, kind: "slow" | "error") =>
        `${part} ${kind === "slow" ? "느림" : "오류"}`,
      killOn: "킬 스위치 켬",
      outcome: (full: number, degraded: number, failed: number) =>
        `전체 ${full}, 축소 ${degraded}, 실패 ${failed}`,
    },
  },
  en: {
    title: "Graceful degradation simulation",
    runs: { off: "All essential", on: "Degrades" },
    runSpec: { off: "timeout 2s", on: "nginx.conf" },
    answer: "answer",
    ms: (value: number | null) => (value === null ? "-" : `${value}ms`),
    status: { full: "full", degraded: "degraded", failed: "failed" },
    failed: (part: string) => `${part} failed`,
    essential: "essential",
    optional: "optional",
    openCalls: (count: number) => `open calls ${count}`,
    killed: "not called",
    copyAge: (age: string | null) => (age === null ? "no copy" : `copy ${age}`),
    blocks: {
      cached: "cache",
      stale: (age: string) => (age ? `copy ${age} old` : "stale copy"),
      omitted: "left out",
    },
    steps: { request: "request", fanOut: "calls", fallback: "fallback", answer: "answer" },
    faultStatus: { slow: "slow", error: "error" },
    stripTitle: (run: string) => `${run}: pages per 0.5 s`,
    legendFull: "Full",
    legendDegraded: "Degraded",
    legendFailed: "Failed",
    legendFault: "Fault",
    modelSpec: "10 pages/s",
    modelTip:
      "Both runs get the same page requests. Each page calls product, reviews and recommendations at once. The all-essential run treats every part as essential with one 2 s timeout. The degrading run follows nginx.conf. A slow dependency answers after 3 s.",
    faultTitle: "Faults",
    faultTip:
      "Slow answers after 3 s; error answers with an error in the usual time. Setting one by hand stops the scripted faults.",
    faultOptions: { ok: "OK", slow: "Slow", error: "Error" },
    reviewsTitle: "reviews (optional)",
    cacheValid: "Keep a copy",
    cacheValidTip: "For this long the cached copy is served without a call. 0 stores nothing.",
    useStale: "Stale copy on failure",
    useStaleTip:
      "When the call ends in an error or a timeout, the copy is served however old it is. Off leaves reviews out.",
    recsTitle: "recommendations (optional)",
    timeout: "Timeout",
    timeoutTip: "With no answer by then the page stops waiting and uses the fallback.",
    staticFallback: "Fixed answer",
    staticFallbackTip:
      "On failure the fixed list bestsellers is served. Off leaves recommendations out.",
    killSwitch: "Kill switch",
    killSwitchTip: "On: recommendations is not called and the fallback is used at once.",
    story: {
      page: "Page",
      spec: (essential: boolean, timeoutMs: number) =>
        `${essential ? "essential" : "optional"}, ${timeoutMs}ms`,
      allHealthy: "all healthy",
      fault: (part: string, kind: "slow" | "error") => `${part} ${kind}`,
      killOn: "kill switch on",
      outcome: (full: number, degraded: number, failed: number) =>
        `full ${full}, degraded ${degraded}, failed ${failed}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
