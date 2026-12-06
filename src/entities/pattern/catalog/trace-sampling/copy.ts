import type { Locale } from "@/shared/i18n/locale";

/** Words on the trace-sampling scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "트레이스 샘플링 시뮬레이션",
    services: "서비스",
    storage: "저장소",
    stream: {
      "keep-all": "모든 트레이스 저장",
      head: "헤드 샘플링: 루트에서 10%",
      tail: "테일 샘플링: 끝까지 모은 뒤 판단",
    },
    gate: "10%",
    buffer: "decision_wait",
    stored: (kept: number, total: number) => `저장 ${kept}/${total}`,
    found: (errors: number, allErrors: number, slow: number, allSlow: number) =>
      `오류 ${errors}/${allErrors}, 느림 ${slow}/${allSlow}`,
    spans: (n: number) => `스팬 ${n}개`,
    legend: { error: "오류", slow: "느림" },
    partial: {
      title: "루트가 25%를 고를 때 서비스별 기록",
      parent: "하류 ParentBased",
      always: "하류 AlwaysSample",
      outcome: (left: number, right: number, total: number) =>
        `부분 트레이스 ${left}/${total} 대 ${right}/${total}`,
    },
    compare: {
      title: "같은 요청 4,000건을 남긴 결과 (실측)",
      columns: ["오류 /40", "느림 /83", "저장 스팬"],
      rows: { keepall: "전체", head10: "헤드 10%", head1: "헤드 1%", tail5: "테일" },
      outcome: "테일은 스팬 4.3%로 오류와 느린 요청을 모두 남김",
    },
    adaptive: {
      title: "엔드포인트별 샘플링된 트레이스 수 (초당)",
      fixed: "고정 확률 0.1%",
      adaptive: "적응형 목표 1개/초",
      perSecond: (value: number) => `${value}/s`,
      outcome: "적응형은 트래픽이 적은 곳의 확률을 올림",
    },
  },
  en: {
    title: "Trace sampling simulation",
    services: "services",
    storage: "storage",
    stream: {
      "keep-all": "Every trace stored",
      head: "Head sampling: 10% at the root",
      tail: "Tail sampling: decide after collecting",
    },
    gate: "10%",
    buffer: "decision_wait",
    stored: (kept: number, total: number) => `stored ${kept}/${total}`,
    found: (errors: number, allErrors: number, slow: number, allSlow: number) =>
      `errors ${errors}/${allErrors}, slow ${slow}/${allSlow}`,
    spans: (n: number) => `${n} spans`,
    legend: { error: "error", slow: "slow" },
    partial: {
      title: "Root picks 25%: what each service records",
      parent: "children ParentBased",
      always: "children AlwaysSample",
      outcome: (left: number, right: number, total: number) =>
        `Partial traces ${left}/${total} vs ${right}/${total}`,
    },
    compare: {
      title: "The same 4,000 requests, kept (recorded)",
      columns: ["errors /40", "slow /83", "stored spans"],
      rows: { keepall: "all", head10: "head 10%", head1: "head 1%", tail5: "tail" },
      outcome: "Tail kept every error and slow trace with 4.3% of spans",
    },
    adaptive: {
      title: "Sampled traces per second, by endpoint",
      fixed: "fixed probability 0.1%",
      adaptive: "adaptive, target 1/s",
      perSecond: (value: number) => `${value}/s`,
      outcome: "Adaptive raises the probability where traffic is low",
    },
  },
} as const satisfies Record<Locale, unknown>;
