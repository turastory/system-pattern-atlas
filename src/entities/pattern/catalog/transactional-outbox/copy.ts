import type {
  Actor,
  Mode,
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
    /** What each step runs, shown under the crash point control. */
    stepDetail: {
      insert: (outbox: boolean) =>
        outbox ? "BEGIN; INSERT orders, outbox" : "BEGIN; INSERT orders",
      commit: "COMMIT",
      "publish-direct": "publisher.publish()",
      poll: "SELECT ... WHERE sent_at IS NULL",
      "read-log": "WAL에서 outbox INSERT 읽기",
      publish: "publisher.publish(), ack",
      "mark-sent": "UPDATE outbox SET sent_at = now()",
      "store-position": "읽은 LSN 저장",
      consume: "주문 처리",
      "commit-offset": "컨슈머 오프셋 커밋",
    },
    rows: {
      pending: "트랜잭션 중",
      committed: "커밋됨",
      rolledBack: "롤백됨",
      sentAt: (sent: boolean) => (sent ? "sent_at now()" : "sent_at NULL"),
    },
    lsn: (stored: boolean) => (stored ? "LSN 저장함" : "LSN 저장 전"),
    topic: "토픽",
    applied: "반영",
    offset: (value: number) => `offset ${value}`,
    afterCommit: (seconds: string) => `커밋 후 ${seconds}s`,
    outcome: "결과",
    down: (actor: string) => `${actor} 중단`,
    outcomes: {
      consistent: "일치",
      "rolled-back": "둘 다 없음",
      lost: "메시지 유실",
      phantom: "유령 메시지",
      "duplicate-applied": "중복 반영",
      "duplicate-ignored": "중복 무시",
    } satisfies Record<Outcome, string>,
    /** Tooltip on the outcome. */
    outcomeTip: {
      consistent: "주문은 커밋됐고 컨슈머는 한 번 반영했습니다.",
      "rolled-back": "롤백돼 주문도 메시지도 없습니다. 요청은 실패합니다.",
      lost: "주문은 커밋됐지만 메시지는 나가지 않았습니다. 다시 보낼 기록도 없습니다.",
      phantom: "메시지는 나갔지만 주문은 롤백됐습니다. 컨슈머는 없는 주문을 처리했습니다.",
      "duplicate-applied": "같은 메시지가 두 번 와서 두 번 반영됐습니다.",
      "duplicate-ignored": "같은 메시지가 두 번 왔지만 id로 알아보고 한 번만 반영했습니다.",
    } satisfies Record<Outcome, string>,
    producerTitle: "발행 방식",
    producerTip:
      "이중 쓰기는 서비스가 DB와 브로커에 따로 씁니다. 아웃박스는 메시지를 주문과 같은 트랜잭션에 저장하고 릴레이가 발행합니다.",
    mode: "방식",
    modes: {
      "dual-write-commit-first": "커밋 후 발행",
      "dual-write-publish-first": "발행 후 커밋",
      "outbox-polling": "아웃박스 폴링",
      "outbox-cdc": "아웃박스 CDC",
    } satisfies Record<Mode, string>,
    pollInterval: "폴링 간격",
    crashTitle: "중단 지점",
    crashTip:
      "고른 단계 직후 그 프로세스가 죽습니다. 1.2초 뒤 재시작하지만 주문 서비스는 재시작하지 않습니다.",
    crashNone: "없음",
    noCrash: "중단 없음",
    consumerTitle: "컨슈머",
    idempotent: "멱등 처리",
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
    stepDetail: {
      insert: (outbox: boolean) =>
        outbox ? "BEGIN; INSERT orders, outbox" : "BEGIN; INSERT orders",
      commit: "COMMIT",
      "publish-direct": "publisher.publish()",
      poll: "SELECT ... WHERE sent_at IS NULL",
      "read-log": "Read the outbox INSERT from the WAL",
      publish: "publisher.publish(), ack",
      "mark-sent": "UPDATE outbox SET sent_at = now()",
      "store-position": "Store the LSN read so far",
      consume: "Handle the order",
      "commit-offset": "Commit the consumer offset",
    },
    rows: {
      pending: "in transaction",
      committed: "committed",
      rolledBack: "rolled back",
      sentAt: (sent: boolean) => (sent ? "sent_at now()" : "sent_at NULL"),
    },
    lsn: (stored: boolean) => (stored ? "LSN stored" : "LSN not stored"),
    topic: "Topic",
    applied: "Applied",
    offset: (value: number) => `offset ${value}`,
    afterCommit: (seconds: string) => `${seconds}s after commit`,
    outcome: "Outcome",
    down: (actor: string) => `${actor} down`,
    outcomes: {
      consistent: "Consistent",
      "rolled-back": "Neither saved",
      lost: "Message lost",
      phantom: "Phantom message",
      "duplicate-applied": "Duplicate applied",
      "duplicate-ignored": "Duplicate ignored",
    } satisfies Record<Outcome, string>,
    outcomeTip: {
      consistent: "The order committed and the consumer applied it once.",
      "rolled-back": "The transaction rolled back: no order, no message. The request fails.",
      lost: "The order committed but the message never left. Nothing is left to resend it from.",
      phantom:
        "The message left but the order rolled back. The consumer handled an order that doesn't exist.",
      "duplicate-applied": "The same message arrived twice and was applied twice.",
      "duplicate-ignored":
        "The same message arrived twice; its id was known, so it was applied once.",
    } satisfies Record<Outcome, string>,
    producerTitle: "Producer",
    producerTip:
      "In a dual write the service writes to the DB and the broker separately. With an outbox the message is saved in the order's transaction and a relay publishes it.",
    mode: "Mode",
    modes: {
      "dual-write-commit-first": "Commit, then publish",
      "dual-write-publish-first": "Publish, then commit",
      "outbox-polling": "Outbox polling",
      "outbox-cdc": "Outbox CDC",
    } satisfies Record<Mode, string>,
    pollInterval: "Poll interval",
    crashTitle: "Crash point",
    crashTip:
      "The process dies right after the chosen step. It restarts after 1.2 s, except the order service.",
    crashNone: "None",
    noCrash: "No crash",
    consumerTitle: "Consumer",
    idempotent: "Idempotent",
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];

/** What a step runs, for the crash point control. */
export function stepDetail(copy: StageCopy, step: StepId, outboxMode: boolean): string {
  const detail = copy.stepDetail[step];
  return typeof detail === "function" ? detail(outboxMode) : detail;
}
