import type { Outcome, StepId } from "@/entities/pattern/catalog/idempotent-consumer/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the idempotent consumer stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "멱등 컨슈머 시뮬레이션",
    broker: "브로커",
    consumer: "컨슈머",
    db: "DB",
    deliveries: "받은 메시지",
    offset: (value: number) => `offset ${value}`,
    steps: {
      receive: "수신",
      apply: "반영",
      record: "id 기록",
      ack: "ack",
    } satisfies Record<StepId, string>,
    balance: "잔액",
    version: (value: number) => `version ${value}`,
    skip: "건너뜀",
    outcomes: {
      "applied-once": "한 번 반영",
      "applied-twice": "두 번 반영",
    } satisfies Record<Outcome, string>,
    down: "컨슈머 중단",
  },
  en: {
    title: "Idempotent consumer simulation",
    broker: "Broker",
    consumer: "Consumer",
    db: "DB",
    deliveries: "Deliveries",
    offset: (value: number) => `offset ${value}`,
    steps: {
      receive: "receive",
      apply: "apply",
      record: "record id",
      ack: "ack",
    } satisfies Record<StepId, string>,
    balance: "Balance",
    version: (value: number) => `version ${value}`,
    skip: "skip",
    outcomes: {
      "applied-once": "Applied once",
      "applied-twice": "Applied twice",
    } satisfies Record<Outcome, string>,
    down: "Consumer down",
  },
} as const satisfies Record<Locale, unknown>;
