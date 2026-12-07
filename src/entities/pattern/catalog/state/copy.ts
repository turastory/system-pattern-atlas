import type { Locale } from "@/shared/i18n/locale";

/** Words on the state scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "주문 단계를 플래그로 둘 때와 상태 머신으로 둘 때",
    thumbTitle:
      "결제, 취소, 배송이 차례로 오자 플래그 주문은 배송을 받아들이고 상태 머신 주문은 거부하는 모습",
    flags: "플래그",
    checks: "이벤트마다 확인하는 조건",
    status: (label: string) => `Status: ${label}`,
    accepted: "받음",
    rejected: "거부",
    broke: (rule: string) => `규칙 위반: ${rule}`,
    propertySummary: (violations: number, sequences: number) =>
      `순서 ${sequences.toLocaleString("ko-KR")}개 중 ${violations.toLocaleString("ko-KR")}개 위반`,
    moved: (from: string, to: string) => `${from}에서 ${to}로`,
    stayed: (event: string, state: string) => `${state}에서 ${event} 거부, 그대로`,
    tableSummary: (violations: number, sequences: number) =>
      `순서 ${sequences.toLocaleString("ko-KR")}개 중 위반 ${violations}개`,
    flagsColumn: "플래그 버전",
    tableColumn: "전이 표 버전",
    flagged: "린터",
    missed: "놓침",
    added: "새로 추가",
    lintSummary: (flagsHit: number, flagsAll: number, tableHit: number, tableAll: number) =>
      `린터가 짚은 곳: 플래그 ${flagsHit}/${flagsAll}, 전이 표 ${tableHit}/${tableAll}`,
    tsc: (code: string) => `TypeScript never 검사: ${code}`,
    context: "Order",
    current: "현재 상태",
    none: "받는 이벤트 없음",
    objectsSummary: "상태 객체가 받는 이벤트만 처리",
  },
  en: {
    title: "Order steps kept as flags, and as a state machine",
    thumbTitle:
      "Pay, cancel and ship arrive in turn: the flag order accepts ship and the state machine rejects it",
    flags: "flags",
    checks: "check per event",
    status: (label: string) => `Status: ${label}`,
    accepted: "accepted",
    rejected: "rejected",
    broke: (rule: string) => `rule broken: ${rule}`,
    propertySummary: (violations: number, sequences: number) =>
      `${violations.toLocaleString("en-US")} of ${sequences.toLocaleString("en-US")} sequences broke a rule`,
    moved: (from: string, to: string) => `${from} to ${to}`,
    stayed: (event: string, state: string) => `${event} rejected in ${state}, unchanged`,
    tableSummary: (violations: number, sequences: number) =>
      `${violations} of ${sequences.toLocaleString("en-US")} sequences broke a rule`,
    flagsColumn: "flag version",
    tableColumn: "table version",
    flagged: "linter",
    missed: "missed",
    added: "new",
    lintSummary: (flagsHit: number, flagsAll: number, tableHit: number, tableAll: number) =>
      `linter found: flags ${flagsHit}/${flagsAll}, table ${tableHit}/${tableAll}`,
    tsc: (code: string) => `TypeScript never check: ${code}`,
    context: "Order",
    current: "current state",
    none: "accepts no event",
    objectsSummary: "each state object handles only its own events",
  },
} as const satisfies Record<Locale, unknown>;
