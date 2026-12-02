import type { ParticipantStatus } from "@/entities/pattern/catalog/two-phase-commit/simulation";
import type { Ending } from "@/entities/pattern/catalog/two-phase-commit/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the two-phase commit stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "2단계 커밋 시뮬레이션",
    coordinator: "코디네이터",
    writer: "다른 쓰기",
    crash: "장애",
    commitPrepared: "COMMIT PREPARED",
    rollbackPrepared: "ROLLBACK PREPARED",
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
    story: {
      prepare: "PREPARE 전송",
      votesYes: "모두 yes",
      voteNo: "no 투표",
      log: (decision: string) => `${decision} 기록`,
      crash: "코디네이터 장애",
      restartLogged: (decision: string) => `재시작, 로그의 ${decision} 전송`,
      restartPresumed: "재시작, 기록 없어 ABORT",
      phase2: (command: string) => `${command} 전송`,
      wait: "다른 쓰기 UPDATE 대기",
      granted: "다른 쓰기 행 잠금 획득",
      timeout: "다른 쓰기 lock_timeout",
    },
  },
  en: {
    title: "Two-phase commit simulation",
    coordinator: "Coordinator",
    writer: "Other writer",
    crash: "crash",
    commitPrepared: "COMMIT PREPARED",
    rollbackPrepared: "ROLLBACK PREPARED",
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
    story: {
      prepare: "PREPARE sent",
      votesYes: "all vote yes",
      voteNo: "a no vote",
      log: (decision: string) => `log ${decision}`,
      crash: "coordinator crashes",
      restartLogged: (decision: string) => `restart, resend logged ${decision}`,
      restartPresumed: "restart, nothing logged: ABORT",
      phase2: (command: string) => `${command} sent`,
      wait: "other writer's UPDATE waits",
      granted: "other writer gets the row",
      timeout: "other writer hits lock_timeout",
    },
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
