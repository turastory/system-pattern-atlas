import type { RowKind } from "@/entities/pattern/catalog/coordinated-omission/simulation";
import type { Locale } from "@/shared/i18n/locale";

const ms = (value: number) => `${Math.round(value * 10) / 10}ms`;

/** Words on the coordinated omission scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "조정된 누락 시뮬레이션",
    rows: {
      steady: "닫힌 루프: 응답 뒤 다음 요청",
      closed: "닫힌 루프: 실제로 보낸 시각부터",
      open: "열린 루프: 보내야 했던 시각부터",
      poolSend: "슬롯 2개: 실제로 보낸 시각부터",
      poolIntended: "슬롯 2개: 보내야 했던 시각부터",
      corrected: "닫힌 루프 + 기대 간격 보정",
    } satisfies Record<RowKind, string>,
    summary: (count: number, p99: number) => `${count}건, p99 ${ms(p99)}`,
    paused: "서비스 멈춤",
    sending: "초당 100건을 보내는 중",
    correcting: "보정: 빠진 표본을 채움",
    outcome: (slow: number) => `50ms를 넘긴 기록 ${slow}건`,
    compare: (top: number, bottom: number) => `50ms 초과: 위 ${top}건, 아래 ${bottom}건`,
    run: {
      title: "같은 멈춤을 잰 p99 (실측)",
      header: "초당 500건 40초, 1초 멈춤 두 번",
      p99: "p99",
      count: "기록 수",
      rows: {
        closed: "닫힌 루프 (Go)",
        open: "열린 루프, 의도한 시각 (Go)",
        k6Closed: "k6 constant-vus",
        k6Open: "k6 constant-arrival-rate",
      },
      outcome: "닫힌 루프의 p99는 열린 루프의 약 80분의 1",
    },
  },
  en: {
    title: "Coordinated omission simulation",
    rows: {
      steady: "closed loop, steady service",
      closed: "closed loop, from the send",
      open: "open loop, from the due time",
      poolSend: "2 slots, from the send",
      poolIntended: "2 slots, from the due time",
      corrected: "closed loop + correction",
    } satisfies Record<RowKind, string>,
    summary: (count: number, p99: number) => `n=${count}, p99 ${ms(p99)}`,
    paused: "service paused",
    sending: "sending 100 requests/s",
    correcting: "correction fills in missing samples",
    outcome: (slow: number) => `${slow} records over 50 ms`,
    compare: (top: number, bottom: number) => `over 50 ms: top ${top}, bottom ${bottom}`,
    run: {
      title: "p99 of the same pauses (recorded)",
      header: "500 requests/s for 40 s, two 1 s pauses",
      p99: "p99",
      count: "recorded",
      rows: {
        closed: "closed loop (Go)",
        open: "open loop, intended time (Go)",
        k6Closed: "k6 constant-vus",
        k6Open: "k6 constant-arrival-rate",
      },
      outcome: "The closed loop's p99 is about 1/80 of the open loop's",
    },
  },
} as const satisfies Record<Locale, unknown>;
