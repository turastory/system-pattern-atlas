import type { Locale } from "@/shared/i18n/locale";

/** Words on the adapter scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "결제 SDK를 checkout 코드가 직접 부를 때와 어댑터를 거칠 때",
    thumbTitle:
      "결제 SDK를 바꾸자 직접 부르는 쪽은 checkout 파일 5개가, 어댑터를 둔 쪽은 어댑터만 바뀌는 모습",
    sdkBefore: "acme SDK",
    sdkAfter: "zeta SDK",
    swap: "acme  ->  zeta",
    checkout: "checkout",
    payments: "payments",
    gateway: "Gateway (타깃)",
    importers: (n: number) => `SDK를 import하는 checkout 파일 ${n}개`,
    diff: (added: number, removed: number) => `+${added} -${removed}`,
    summary: (files: number, checkout: number, added: number, removed: number) =>
      `바뀐 파일 ${files}개, checkout ${checkout}개, +${added} -${removed}줄`,
    noop: "빈 메서드",
    charge: "Charge (가짜 SDK)",
    direct: "직접",
    viaAdapter: "어댑터",
    ns: (ns: number) => `${ns} ns`,
    allocs: (direct: number, adapter: number) => `할당 ${direct} / ${adapter}`,
    benchSummary: (noop: number, charge: number) => `호출당 추가 시간: ${noop} ns / ${charge} ns`,
    depguard: "golangci-lint depguard",
    directState: "직접 부르기",
    adaptedState: "어댑터",
    allowed: "허용",
    depguardSummary: (direct: number, adapted: number) =>
      `걸린 파일: 직접 ${direct}개 / 어댑터 ${adapted}개`,
  },
  en: {
    title: "Checkout code calling a payment SDK directly, and through an adapter",
    thumbTitle:
      "Swapping the payment SDK changes all five checkout files when checkout calls it directly, and only the adapter when there is one",
    sdkBefore: "acme SDK",
    sdkAfter: "zeta SDK",
    swap: "acme  ->  zeta",
    checkout: "checkout",
    payments: "payments",
    gateway: "Gateway (target)",
    importers: (n: number) => `${n} checkout files import the SDK`,
    diff: (added: number, removed: number) => `+${added} -${removed}`,
    summary: (files: number, checkout: number, added: number, removed: number) =>
      `${files} files changed, ${checkout} in checkout, +${added} -${removed} lines`,
    noop: "empty method",
    charge: "Charge (fake SDK)",
    direct: "direct",
    viaAdapter: "adapter",
    ns: (ns: number) => `${ns} ns`,
    allocs: (direct: number, adapter: number) => `allocs ${direct} / ${adapter}`,
    benchSummary: (noop: number, charge: number) => `extra per call: ${noop} ns / ${charge} ns`,
    depguard: "golangci-lint depguard",
    directState: "direct calls",
    adaptedState: "adapter",
    allowed: "allowed",
    depguardSummary: (direct: number, adapted: number) =>
      `flagged files: direct ${direct} / adapter ${adapted}`,
  },
} as const satisfies Record<Locale, unknown>;
