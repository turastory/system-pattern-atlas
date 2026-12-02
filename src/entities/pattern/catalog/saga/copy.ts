import type { Service } from "@/entities/pattern/catalog/saga/simulation";
import type { Ending, StepKind } from "@/entities/pattern/catalog/saga/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the saga stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "사가 시뮬레이션",
    orchestrator: "오케스트레이터",
    client: "클라이언트",
    services: {
      order: "주문",
      inventory: "재고",
      payment: "결제",
      shipping: "배송",
    } satisfies Record<Service, string>,
    sagaStatus: "SagaStatus",
    /** Captions over each service's value. */
    values: {
      order: "주문 상태",
      inventory: "남은 재고",
      payment: "결제액",
      shipping: "발송",
    } satisfies Record<Service, string>,
    held: (count: number) => `예약 ${count}`,
    refunded: (amount: number) => `환불 ${amount}`,
    shipped: "발송",
    readerSaw: "읽은 주문",
    /** Suffix after a step name. */
    stepSuffix: {
      commit: "",
      refuse: "거절",
      error: "오류",
      compensate: "",
      repeat: "또 실행",
      skip: "건너뜀",
      other: "",
    } satisfies Record<StepKind, string>,
    otherStep: "다른 주문 -1",
    lost: "응답 유실",
    endings: {
      completed: "완료",
      compensated: "보상 완료",
      stuck: "stuck: 사람이 마무리",
      "double-refund": "이중 환불",
      "stock-mismatch": "재고 불일치",
    } satisfies Record<Ending, string>,
  },
  en: {
    title: "Saga simulation",
    orchestrator: "Orchestrator",
    client: "Client",
    services: {
      order: "Order",
      inventory: "Inventory",
      payment: "Payment",
      shipping: "Shipping",
    } satisfies Record<Service, string>,
    sagaStatus: "SagaStatus",
    values: {
      order: "Order status",
      inventory: "Stock left",
      payment: "Charged",
      shipping: "Shipped",
    } satisfies Record<Service, string>,
    held: (count: number) => `${count} held`,
    refunded: (amount: number) => `refunded ${amount}`,
    shipped: "yes",
    readerSaw: "Reader saw",
    stepSuffix: {
      commit: "",
      refuse: "refused",
      error: "error",
      compensate: "",
      repeat: "again",
      skip: "skipped",
      other: "",
    } satisfies Record<StepKind, string>,
    otherStep: "other order -1",
    lost: "reply lost",
    endings: {
      completed: "Completed",
      compensated: "Compensated",
      stuck: "stuck: needs a person",
      "double-refund": "Refunded twice",
      "stock-mismatch": "Stock mismatch",
    } satisfies Record<Ending, string>,
  },
} as const satisfies Record<Locale, unknown>;
