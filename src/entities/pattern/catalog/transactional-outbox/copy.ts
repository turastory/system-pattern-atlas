import type {
  EventKind,
  Mode,
  Outcome,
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
    },
    short: { service: "서비스", db: "DB", relay: "릴레이", broker: "브로커", consumer: "컨슈머" },
    playback: { play: "재생", pause: "일시 정지", step: "0.4초 진행", speed: "속도" },
    clock: (seconds: string) => `${seconds}초`,
    replay: "처음부터",
    modeLabel: "메시지를 보내는 방법",
    modes: {
      "dual-write-commit-first": "이중 쓰기: 커밋 후 발행",
      "dual-write-publish-first": "이중 쓰기: 발행 후 커밋",
      "outbox-polling": "아웃박스: 폴링 릴레이",
      "outbox-cdc": "아웃박스: 로그 테일링(CDC)",
    } satisfies Record<Mode, string>,
    down: "중단",
    up: "정상",
    unused: "안 씀",
    copies: (count: number) => `${count}건`,
    appliedBadge: (count: number) => `반영 ${count}`,
    tables: {
      orders: "orders",
      outbox: "outbox",
      topic: "토픽 outbox.event.order",
      consumer: "컨슈머",
      noOutbox: "이 방식에는 아웃박스 테이블이 없습니다",
      empty: "비어 있음",
      orderState: {
        none: "",
        pending: "트랜잭션 중",
        committed: "커밋됨",
        "rolled-back": "롤백됨",
      },
      sentAt: (sent: boolean) => (sent ? "sent_at = now()" : "sent_at = NULL"),
      position: (stored: boolean) => (stored ? "LSN 저장함" : "LSN 저장 전"),
      offset: "커밋한 오프셋",
      processed: "processed_messages",
      processedOff: "기록 안 함(멱등 처리 꺼짐)",
      applied: "주문 처리 반영 횟수",
    },
    steps: {
      insert: (outbox: boolean) =>
        outbox ? "BEGIN; orders, outbox에 INSERT" : "BEGIN; orders에 INSERT",
      commit: "COMMIT",
      "publish-direct": "서비스가 브로커에 발행",
      poll: "SELECT ... WHERE sent_at IS NULL",
      "read-log": "WAL에서 outbox INSERT 읽기",
      publish: (offset: number) => `브로커에 발행, ack (오프셋 ${offset})`,
      "mark-sent": "UPDATE outbox SET sent_at",
      "store-position": "읽은 LSN 저장",
      consume: (offset: number) => `메시지 처리 (오프셋 ${offset})`,
      "commit-offset": "오프셋 커밋",
      crash: "프로세스 중단",
      restart: "재시작",
      rollback: "ROLLBACK (연결 끊김)",
      "skip-duplicate": "처리한 id라 건너뜀",
    },
    logTitle: "이번 실행의 단계",
    crashTitle: "중단 지점과 결과",
    crashNone: "중단 없음",
    crashAfter: (step: string) => `${step} 직후`,
    crashHint: "이 지점에서 중단하고 처음부터 다시 실행합니다",
    pollInterval: "폴링 릴레이 간격",
    idempotent: "멱등 컨슈머 (processed_messages에 id 기록)",
    outcomeTitle: "결과",
    running: "진행 중",
    publishDelay: (ms: number) => `커밋 후 발행까지 ${(ms / 1000).toFixed(1)}초`,
    outcomes: {
      consistent: "일치",
      "rolled-back": "둘 다 없음",
      lost: "메시지 유실",
      phantom: "유령 메시지",
      "duplicate-applied": "중복 반영",
      "duplicate-ignored": "중복 무시",
    } satisfies Record<Outcome, string>,
    outcomeDetail: {
      consistent: "주문은 커밋됐고 컨슈머는 한 번 반영했습니다.",
      "rolled-back": "트랜잭션이 롤백돼 주문도 메시지도 없습니다. 요청은 실패로 끝납니다.",
      lost: "주문은 커밋됐지만 메시지는 발행되지 않았습니다. 다시 보낼 기록도 남지 않았습니다.",
      phantom: "메시지는 발행됐지만 주문은 롤백됐습니다. 컨슈머는 없는 주문을 처리했습니다.",
      "duplicate-applied": "같은 메시지가 두 번 전달돼 컨슈머가 두 번 반영했습니다.",
      "duplicate-ignored":
        "같은 메시지가 두 번 전달됐지만 컨슈머가 id로 알아보고 한 번만 반영했습니다.",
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
    },
    short: { service: "Service", db: "DB", relay: "Relay", broker: "Broker", consumer: "Consumer" },
    playback: { play: "Play", pause: "Pause", step: "Step 0.4 s", speed: "Speed" },
    clock: (seconds: string) => `${seconds} s`,
    replay: "Restart",
    modeLabel: "How the message leaves the service",
    modes: {
      "dual-write-commit-first": "Dual write: commit, then publish",
      "dual-write-publish-first": "Dual write: publish, then commit",
      "outbox-polling": "Outbox: polling publisher",
      "outbox-cdc": "Outbox: transaction log tailing (CDC)",
    } satisfies Record<Mode, string>,
    down: "Down",
    up: "Up",
    unused: "Unused",
    copies: (count: number) => `${count} msg`,
    appliedBadge: (count: number) => `Applied ${count}`,
    tables: {
      orders: "orders",
      outbox: "outbox",
      topic: "Topic outbox.event.order",
      consumer: "Consumer",
      noOutbox: "No outbox table in this mode",
      empty: "Empty",
      orderState: {
        none: "",
        pending: "In transaction",
        committed: "Committed",
        "rolled-back": "Rolled back",
      },
      sentAt: (sent: boolean) => (sent ? "sent_at = now()" : "sent_at = NULL"),
      position: (stored: boolean) => (stored ? "LSN stored" : "LSN not stored yet"),
      offset: "Committed offset",
      processed: "processed_messages",
      processedOff: "Not recorded (idempotency off)",
      applied: "Times the order was applied",
    },
    steps: {
      insert: (outbox: boolean) =>
        outbox ? "BEGIN; INSERT into orders, outbox" : "BEGIN; INSERT into orders",
      commit: "COMMIT",
      "publish-direct": "Service publishes to the broker",
      poll: "SELECT ... WHERE sent_at IS NULL",
      "read-log": "Read the outbox INSERT from the WAL",
      publish: (offset: number) => `Publish, broker acks (offset ${offset})`,
      "mark-sent": "UPDATE outbox SET sent_at",
      "store-position": "Store the LSN read so far",
      consume: (offset: number) => `Handle message (offset ${offset})`,
      "commit-offset": "Commit offset",
      crash: "Process crashes",
      restart: "Restarts",
      rollback: "ROLLBACK (connection lost)",
      "skip-duplicate": "Known id, skipped",
    },
    logTitle: "Steps in this run",
    crashTitle: "Crash point and outcome",
    crashNone: "No crash",
    crashAfter: (step: string) => `Right after: ${step}`,
    crashHint: "Crash here and rerun from the start",
    pollInterval: "Polling publisher interval",
    idempotent: "Idempotent consumer (records ids in processed_messages)",
    outcomeTitle: "Outcome",
    running: "Running",
    publishDelay: (ms: number) => `${(ms / 1000).toFixed(1)} s from commit to publish`,
    outcomes: {
      consistent: "Consistent",
      "rolled-back": "Neither saved",
      lost: "Message lost",
      phantom: "Phantom message",
      "duplicate-applied": "Duplicate applied",
      "duplicate-ignored": "Duplicate ignored",
    } satisfies Record<Outcome, string>,
    outcomeDetail: {
      consistent: "The order committed and the consumer applied it once.",
      "rolled-back":
        "The transaction rolled back, so there is no order and no message. The request fails.",
      lost: "The order committed but the message was never published, and nothing is left to retry it from.",
      phantom:
        "The message was published but the order rolled back. The consumer acted on an order that doesn't exist.",
      "duplicate-applied": "The same message arrived twice and the consumer applied it twice.",
      "duplicate-ignored":
        "The same message arrived twice; the consumer recognized its id and applied it once.",
    } satisfies Record<Outcome, string>,
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];

/** One line for an event in the step log. */
export function eventText(
  copy: StageCopy,
  kind: EventKind,
  outboxMode: boolean,
  offset = 0,
): string {
  switch (kind) {
    case "insert":
      return copy.steps.insert(outboxMode);
    case "publish":
      return copy.steps.publish(offset);
    case "consume":
      return copy.steps.consume(offset);
    default:
      return copy.steps[kind];
  }
}
