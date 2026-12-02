import type { CommitMode, Outcome } from "@/entities/pattern/catalog/delivery-semantics/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the delivery semantics stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "전달 보장 수준 시뮬레이션",
    consumer: "컨슈머",
    mail: "메일",
    producer: "프로듀서",
    broker: "브로커",
    txScope: "Kafka 트랜잭션",
    txScopeTip:
      "출력 레코드와 입력 오프셋이 한 트랜잭션으로 커밋됩니다. 정확히 한 번은 이 상자 안에만 해당합니다.",
    offset: (value: number) => `offset ${value}`,
    committedTip: "그룹이 기억하는 위치입니다. 재시작하면 여기부터 다시 읽습니다.",
    stableTip:
      "read_committed 컨슈머는 열린 트랜잭션의 첫 레코드 앞까지만 읽습니다. 중단된 레코드는 받지 않습니다.",
    steps: {
      poll: "poll",
      commitSync: "commitSync",
      commitTransaction: "commitTransaction",
      receipt: "영수증 쓰기",
      email: "메일 발송",
      send: "send",
      ack: "ack",
      dropped: "중복 버림",
    },
    receiptsOf: (order: string) => `${order} 영수증`,
    emailsOf: (order: string) => `${order} 메일`,
    loggedOf: (record: string) => `${record} 기록`,
    outsideKafka: "Kafka 밖",
    times: (count: number) => `×${count}`,
    seq: (value: number) => `seq ${value}`,
    aborted: "중단된 트랜잭션",
    open: "열린 트랜잭션",
    outcomes: {
      lost: "o-2 유실: 최대 한 번",
      duplicated: "o-2 두 번: 최소 한 번",
      "exactly-once": "o-2 한 번",
    } satisfies Record<Outcome, string>,
    emailTwice: "영수증 한 번, 메일 두 번",
    down: "컨슈머 중단",
    consumerTitle: "컨슈머",
    consumerTip:
      "처리 전에 커밋하면 그 사이에 죽을 때 메시지를 잃습니다. 처리 뒤에 커밋하면 같은 메시지를 다시 받습니다. 트랜잭션은 영수증과 오프셋을 함께 커밋합니다.",
    mode: "커밋 순서",
    modes: {
      "commit-before-process": "처리 전 커밋",
      "commit-after-process": "처리 후 커밋",
      transactional: "트랜잭션",
    } satisfies Record<CommitMode, string>,
    faultTitle: "장애",
    faultTip:
      "컨슈머는 o-2를 다루다 고른 단계 직후에 죽고, 재시작하면 커밋된 오프셋부터 다시 읽습니다. 프로듀서는 p-1의 ack를 받지 못하면 request.timeout.ms 뒤에 다시 보냅니다.",
    crashAfter: "o-2 중단 지점",
    crashNone: "없음",
    noCrash: "중단 없음",
    ackLost: "p-1 ack 유실",
    producerTitle: "프로듀서",
    producerTip:
      "멱등 프로듀서는 재전송에 같은 producer id와 시퀀스 번호를 붙이고, 브로커는 이미 쓴 번호를 다시 쓰지 않습니다.",
    idempotence: "멱등 프로듀서",
    loggedOutcomes: { once: "p-1 한 번 기록", twice: "p-1 두 번 기록" },
  },
  en: {
    title: "Delivery semantics simulation",
    consumer: "Consumer",
    mail: "Mail",
    producer: "Producer",
    broker: "Broker",
    txScope: "Kafka transaction",
    txScopeTip:
      "The output record and the input offset commit in one transaction. Exactly-once covers only what is inside this box.",
    offset: (value: number) => `offset ${value}`,
    committedTip: "The position the group keeps. After a restart, reading starts here again.",
    stableTip:
      "A read_committed consumer reads only up to the first record of an open transaction. It never gets aborted records.",
    steps: {
      poll: "poll",
      commitSync: "commitSync",
      commitTransaction: "commitTransaction",
      receipt: "write receipt",
      email: "send email",
      send: "send",
      ack: "ack",
      dropped: "dropped",
    },
    receiptsOf: (order: string) => `${order} receipts`,
    emailsOf: (order: string) => `${order} emails`,
    loggedOf: (record: string) => `${record} in log`,
    outsideKafka: "outside Kafka",
    times: (count: number) => `×${count}`,
    seq: (value: number) => `seq ${value}`,
    aborted: "Aborted transaction",
    open: "Open transaction",
    outcomes: {
      lost: "o-2 lost: at most once",
      duplicated: "o-2 twice: at least once",
      "exactly-once": "o-2 once",
    } satisfies Record<Outcome, string>,
    emailTwice: "Receipt once, email twice",
    down: "Consumer down",
    consumerTitle: "Consumer",
    consumerTip:
      "Committing before processing loses the message if the consumer dies in between. Committing after processing delivers it again. A transaction commits the receipt and the offset together.",
    mode: "Commit order",
    modes: {
      "commit-before-process": "Commit first",
      "commit-after-process": "Process first",
      transactional: "Transaction",
    } satisfies Record<CommitMode, string>,
    faultTitle: "Fault",
    faultTip:
      "The consumer dies right after the chosen step while handling o-2 and, after restarting, reads again from the committed offset. If the producer gets no ack for p-1, it resends after request.timeout.ms.",
    crashAfter: "o-2 crash after",
    crashNone: "None",
    noCrash: "No crash",
    ackLost: "p-1 ack lost",
    producerTitle: "Producer",
    producerTip:
      "An idempotent producer sends a resend with the same producer id and sequence number, and the broker does not write a number it already has.",
    idempotence: "Idempotent producer",
    loggedOutcomes: { once: "p-1 in the log once", twice: "p-1 in the log twice" },
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
