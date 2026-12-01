import type {
  Mode,
  Outcome,
  StepId,
} from "@/entities/pattern/catalog/idempotent-consumer/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the idempotent consumer stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "멱등 컨슈머 시뮬레이션",
    broker: "브로커",
    consumer: "컨슈머",
    db: "DB",
    partition: "partition 0",
    deliveries: "받은 메시지",
    offset: (value: number) => `offset ${value}`,
    committedTip: "브로커가 기억하는 컨슈머 위치입니다. 재시작하면 여기부터 다시 받습니다.",
    steps: {
      receive: "수신",
      apply: "반영",
      record: "id 기록",
      ack: "ack",
    } satisfies Record<StepId, string>,
    /** What each step runs, shown under the crash point control. */
    stepDetail: {
      receive: () => "poll()",
      apply: (mode: Mode) =>
        mode === "dedup-table"
          ? "INSERT processed_messages; UPDATE accounts; COMMIT"
          : mode === "conditional-update"
            ? "UPDATE accounts ... WHERE version < $3; COMMIT"
            : "UPDATE accounts; COMMIT",
      record: () => "INSERT processed_messages; COMMIT",
      ack: () => "commit offset + 1",
    } satisfies Record<StepId, (mode: Mode) => string>,
    balance: "잔액",
    expected: (value: number) => `기대값 ${value}`,
    version: (value: number) => `version ${value}`,
    tx: "트랜잭션",
    txN: (n: number) => `트랜잭션 ${n}`,
    skip: "건너뜀",
    unused: "안 씀",
    outcomes: {
      "applied-once": "한 번 반영",
      "applied-twice": "두 번 반영",
    } satisfies Record<Outcome, string>,
    outcomeTip: {
      "applied-once": "메시지마다 효과가 한 번씩 반영됐습니다. 잔액은 180입니다.",
      "applied-twice": "다시 온 메시지의 효과가 한 번 더 더해졌습니다.",
    } satisfies Record<Outcome, string>,
    down: "컨슈머 중단",
    consumerTitle: "컨슈머",
    consumerTip:
      "처리 기록은 메시지 id를 효과와 같은 트랜잭션에 넣습니다. 커밋 후 따로 기록하면 두 트랜잭션 사이가 빕니다. 버전 조건 UPDATE는 기록 없이 옛 이벤트를 0행으로 넘깁니다.",
    mode: "중복 처리",
    modes: {
      none: "없음",
      "dedup-table": "같은 트랜잭션에 기록",
      "dedup-after-commit": "커밋 후 따로 기록",
      "conditional-update": "버전 조건 UPDATE",
    } satisfies Record<Mode, string>,
    retention: "기록 보관",
    retentionTip:
      "이 시간이 지난 id는 지워집니다. 재전송보다 짧으면 다시 온 메시지를 알아보지 못합니다. 실제로는 며칠 단위이고 이 시뮬레이션은 초 단위로 줄였습니다.",
    faultTitle: "장애",
    faultTip:
      "고른 단계 직후 컨슈머가 죽고, 재시작하면 커밋된 오프셋부터 다시 받습니다. ack 유실이나 리밸런스로 오프셋을 커밋하지 못한 경우도 같습니다.",
    crashAfter: "중단 지점",
    crashNone: "없음",
    noCrash: "중단 없음",
    onMessage: "메시지",
    redelivery: "재전송까지",
    redeliveryTip: "컨슈머가 죽은 뒤 같은 메시지를 다시 받기까지 걸리는 시간입니다.",
  },
  en: {
    title: "Idempotent consumer simulation",
    broker: "Broker",
    consumer: "Consumer",
    db: "DB",
    partition: "partition 0",
    deliveries: "Deliveries",
    offset: (value: number) => `offset ${value}`,
    committedTip:
      "The consumer position the broker keeps. After a restart, delivery starts here again.",
    steps: {
      receive: "receive",
      apply: "apply",
      record: "record id",
      ack: "ack",
    } satisfies Record<StepId, string>,
    stepDetail: {
      receive: () => "poll()",
      apply: (mode: Mode) =>
        mode === "dedup-table"
          ? "INSERT processed_messages; UPDATE accounts; COMMIT"
          : mode === "conditional-update"
            ? "UPDATE accounts ... WHERE version < $3; COMMIT"
            : "UPDATE accounts; COMMIT",
      record: () => "INSERT processed_messages; COMMIT",
      ack: () => "commit offset + 1",
    } satisfies Record<StepId, (mode: Mode) => string>,
    balance: "Balance",
    expected: (value: number) => `expected ${value}`,
    version: (value: number) => `version ${value}`,
    tx: "transaction",
    txN: (n: number) => `transaction ${n}`,
    skip: "skip",
    unused: "unused",
    outcomes: {
      "applied-once": "Applied once",
      "applied-twice": "Applied twice",
    } satisfies Record<Outcome, string>,
    outcomeTip: {
      "applied-once": "Each message's effect was applied once. The balance is 180.",
      "applied-twice": "The redelivered message's effect was added a second time.",
    } satisfies Record<Outcome, string>,
    down: "Consumer down",
    consumerTitle: "Consumer",
    consumerTip:
      "A record puts the message id in the effect's transaction. Recording it after the commit leaves a gap between two transactions. A version-conditioned UPDATE skips old events as 0 rows, with no record.",
    mode: "Duplicates",
    modes: {
      none: "None",
      "dedup-table": "Record in the same transaction",
      "dedup-after-commit": "Record after commit",
      "conditional-update": "Version-conditioned UPDATE",
    } satisfies Record<Mode, string>,
    retention: "Ids kept",
    retentionTip:
      "Ids older than this are deleted. If that is shorter than a redelivery takes, the copy is not recognised. Real setups keep days; this simulation shrinks that to seconds.",
    faultTitle: "Fault",
    faultTip:
      "The consumer dies right after the chosen step and, after restarting, receives again from the committed offset. A lost ack or a rebalance before the offset commit has the same effect.",
    crashAfter: "Crash after",
    crashNone: "None",
    noCrash: "No crash",
    onMessage: "Message",
    redelivery: "Until redelivery",
    redeliveryTip: "Time from the consumer's crash until it receives the same message again.",
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
