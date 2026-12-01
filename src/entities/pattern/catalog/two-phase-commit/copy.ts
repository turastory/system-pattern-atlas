import type {
  CrashPoint,
  ParticipantStatus,
} from "@/entities/pattern/catalog/two-phase-commit/simulation";
import type { Ending } from "@/entities/pattern/catalog/two-phase-commit/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the two-phase commit stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "2단계 커밋 시뮬레이션",
    coordinator: "코디네이터",
    writer: "다른 쓰기",
    /** Step names next to the numbered badges. */
    prepare: "PREPARE TRANSACTION",
    prepareShort: "PREPARE",
    yes: "yes",
    no: "no",
    log: (decision: string) => `${decision} 기록`,
    crash: "장애",
    restart: "재시작",
    commitPrepared: "COMMIT PREPARED",
    rollbackPrepared: "ROLLBACK PREPARED",
    commitShort: "COMMIT",
    rollbackShort: "ROLLBACK",
    wait: "UPDATE 대기",
    waitShort: "UPDATE",
    granted: "행 잠금 획득",
    grantedShort: "획득",
    timeout: "lock_timeout",
    /** Mono tag on accounts-2's in-doubt stretch. */
    preparedRow: "pg_prepared_xacts",
    /** Captions over the values. */
    decisionLog: "결정 로그",
    inDoubt: "인다우트",
    lockWait: "잠금 대기",
    presumedAbort: "기록 없어 ABORT",
    status: {
      working: "작업 중",
      prepared: "준비됨, 잠금 유지",
      committed: "커밋",
      aborted: "롤백",
    } satisfies Record<ParticipantStatus, string>,
    statusShort: {
      working: "작업 중",
      prepared: "잠금 유지",
      committed: "커밋",
      aborted: "롤백",
    } satisfies Record<ParticipantStatus, string>,
    writerStatus: {
      waiting: "대기 중",
      granted: "획득",
      "timed-out": "lock_timeout",
    },
    down: "코디네이터 다운",
    endings: {
      committed: "커밋",
      aborted: "롤백",
      "committed-after-restart": "재시작 후 커밋",
      "aborted-after-restart": "재시작 후 롤백",
      "writer-timeout": "다른 쓰기 시간 초과",
    } satisfies Record<Ending, string>,
    coordinatorTitle: "코디네이터",
    crashAt: "장애 시점",
    crashTip:
      "점 색은 지금 설정에서 그 시점의 장애가 어떻게 끝나는지입니다. 주황은 참여자가 재시작까지 잠금을 쥐고 기다린 경우입니다.",
    crashPoints: {
      none: "없음",
      "before-decision": "결정 전",
      "after-decision": "결정 후",
      "mid-commit": "커밋 중",
    } satisfies Record<CrashPoint, string>,
    recovery: "복구까지",
    recoveryTip:
      "코디네이터가 다시 떠서 로그를 읽기까지 걸리는 시간입니다. 그동안 찬성한 참여자는 혼자 커밋도 롤백도 할 수 없습니다.",
    participantsTitle: "참여자",
    maxPrepared: "준비 트랜잭션 수",
    maxPreparedTip:
      "PostgreSQL 기본값은 0이라 PREPARE TRANSACTION이 실패하고 반대표가 됩니다. 바꾸면 서버를 재시작해야 합니다.",
    voteNo: "PREPARE 실패",
    voteNoTip: "CHECK 제약 위반처럼 PREPARE가 실패한 참여자는 롤백하고 반대표를 냅니다.",
    voteNoNone: "없음",
    writerTitle: "다른 쓰기",
    writerAt: "시작",
    writerAtTip: "accounts-2에서 같은 행을 UPDATE하는 다른 트랜잭션이 시작하는 시각입니다.",
    lockTimeout: "대기 한도",
    lockTimeoutTip:
      "이 시간 안에 행 잠금을 얻지 못하면 UPDATE가 실패합니다. 0이면 PostgreSQL처럼 끝없이 기다립니다.",
    forever: "0 (무한)",
  },
  en: {
    title: "Two-phase commit simulation",
    coordinator: "Coordinator",
    writer: "Other writer",
    prepare: "PREPARE TRANSACTION",
    prepareShort: "PREPARE",
    yes: "yes",
    no: "no",
    log: (decision: string) => `log ${decision}`,
    crash: "crash",
    restart: "restart",
    commitPrepared: "COMMIT PREPARED",
    rollbackPrepared: "ROLLBACK PREPARED",
    commitShort: "COMMIT",
    rollbackShort: "ROLLBACK",
    wait: "UPDATE waits",
    waitShort: "UPDATE",
    granted: "gets the row",
    grantedShort: "gets it",
    timeout: "lock_timeout",
    preparedRow: "pg_prepared_xacts",
    decisionLog: "Decision log",
    inDoubt: "In doubt",
    lockWait: "Lock wait",
    presumedAbort: "none: ABORT",
    status: {
      working: "working",
      prepared: "prepared, locks held",
      committed: "committed",
      aborted: "rolled back",
    } satisfies Record<ParticipantStatus, string>,
    statusShort: {
      working: "working",
      prepared: "locks held",
      committed: "committed",
      aborted: "rolled back",
    } satisfies Record<ParticipantStatus, string>,
    writerStatus: {
      waiting: "waiting",
      granted: "granted",
      "timed-out": "lock_timeout",
    },
    down: "Coordinator down",
    endings: {
      committed: "Committed",
      aborted: "Rolled back",
      "committed-after-restart": "Committed after restart",
      "aborted-after-restart": "Rolled back after restart",
      "writer-timeout": "Other writer timed out",
    } satisfies Record<Ending, string>,
    coordinatorTitle: "Coordinator",
    crashAt: "Crash point",
    crashTip:
      "Each dot shows how a crash there ends with the current settings. Amber means participants held their locks until the restart.",
    crashPoints: {
      none: "None",
      "before-decision": "Before decision",
      "after-decision": "After decision",
      "mid-commit": "Mid-commit",
    } satisfies Record<CrashPoint, string>,
    recovery: "Down for",
    recoveryTip:
      "Time until the coordinator is back and reads its log. Until then a participant that voted yes can neither commit nor roll back on its own.",
    participantsTitle: "Participants",
    maxPrepared: "Prepared slots",
    maxPreparedTip:
      "PostgreSQL defaults to 0, so PREPARE TRANSACTION fails and counts as a no vote. Changing it needs a server restart.",
    voteNo: "PREPARE fails",
    voteNoTip:
      "A participant whose PREPARE fails (a CHECK constraint, say) rolls back and votes no.",
    voteNoNone: "None",
    writerTitle: "Other writer",
    writerAt: "Starts at",
    writerAtTip: "When another transaction tries to UPDATE the same row on accounts-2.",
    lockTimeout: "Wait limit",
    lockTimeoutTip:
      "If the UPDATE can't get the row lock in this time, it fails. 0 waits forever, as in PostgreSQL.",
    forever: "0 (forever)",
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
