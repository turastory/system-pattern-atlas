import type {
  Actor,
  Outcome,
  StepId,
} from "@/entities/pattern/catalog/transactional-outbox/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the transactional outbox stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "트랜잭셔널 아웃박스 시뮬레이션",
    nodes: {
      service: "주문 서비스",
      db: "DB",
      relay: "릴레이",
      broker: "브로커",
      consumer: "컨슈머",
    } satisfies Record<Actor, string>,
    /** Step names on the diagram. */
    steps: {
      insert: "INSERT",
      commit: "COMMIT",
      "publish-direct": "발행",
      poll: "폴링",
      "read-log": "WAL 읽기",
      publish: "발행",
      "mark-sent": "sent_at 기록",
      "store-position": "LSN 저장",
      consume: "처리",
      "commit-offset": "오프셋 커밋",
    } satisfies Record<StepId, string>,
    topic: "토픽",
    applied: "반영",
    down: (actor: string) => `${actor} 중단`,
    outcomes: {
      consistent: "일치",
      "rolled-back": "둘 다 없음",
      lost: "메시지 유실",
      phantom: "유령 메시지",
      "duplicate-applied": "중복 반영",
      "duplicate-ignored": "중복 무시",
    } satisfies Record<Outcome, string>,
  },
  en: {
    title: "Transactional outbox simulation",
    nodes: {
      service: "Order service",
      db: "DB",
      relay: "Relay",
      broker: "Broker",
      consumer: "Consumer",
    } satisfies Record<Actor, string>,
    steps: {
      insert: "INSERT",
      commit: "COMMIT",
      "publish-direct": "publish",
      poll: "poll",
      "read-log": "read WAL",
      publish: "publish",
      "mark-sent": "set sent_at",
      "store-position": "store LSN",
      consume: "handle",
      "commit-offset": "commit offset",
    } satisfies Record<StepId, string>,
    topic: "Topic",
    applied: "Applied",
    down: (actor: string) => `${actor} down`,
    outcomes: {
      consistent: "Consistent",
      "rolled-back": "Neither saved",
      lost: "Message lost",
      phantom: "Phantom message",
      "duplicate-applied": "Duplicate applied",
      "duplicate-ignored": "Duplicate ignored",
    } satisfies Record<Outcome, string>,
  },
} as const satisfies Record<Locale, unknown>;
