import {
  DEFAULT_PARAMS,
  type SimulationParams,
} from "@/entities/pattern/catalog/two-phase-commit/simulation";
import type { StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/two-phase-commit.tsv (guide.ts와 같은 주장만 씁니다)

export interface StoryChapter {
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  commit: { ...DEFAULT_PARAMS, crashAt: "none" },
  voteNo: { ...DEFAULT_PARAMS, crashAt: "none", voteNo: "accounts-2" },
  beforeDecision: { ...DEFAULT_PARAMS, crashAt: "before-decision" },
  midCommit: { ...DEFAULT_PARAMS, crashAt: "mid-commit" },
  lockTimeout: { ...DEFAULT_PARAMS, crashAt: "before-decision", lockTimeoutMs: 1000 },
  disabled: { ...DEFAULT_PARAMS, crashAt: "none", maxPreparedTransactions: 0 },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<Locale, readonly StoryChapter[]> = {
  ko: [
    {
      title: "모두 준비되면 함께 커밋한다",
      scene: SCENES.commit,
      body: [
        "송금 하나가 accounts-1에서 금액을 빼고 accounts-2에 더합니다. 두 DB의 변경은 함께 커밋되거나 함께 취소돼야 합니다.",
        "코디네이터가 PREPARE를 보내면 각 참여자는 PREPARE TRANSACTION으로 변경을 디스크에 남기고 yes를 보냅니다. 모두 yes면 코디네이터는 커밋 결정을 로그에 쓰고 COMMIT PREPARED를 보냅니다. 준비된 변경은 커밋 전까지 다른 세션에 보이지 않습니다.",
      ],
      note: {
        kind: "cost",
        text: "참여자는 투표 전에 잠금을 잡고 2단계 메시지가 올 때까지 쥡니다. 이 시뮬레이션에서 같은 행을 바꾸려는 다른 쓰기는 COMMIT PREPARED가 accounts-2에 도착할 때까지 200ms를 기다립니다.",
      },
    },
    {
      title: "하나라도 반대하면 모두 롤백한다",
      scene: SCENES.voteNo,
      body: [
        "CHECK 제약 위반처럼 PREPARE가 실패한 참여자는 롤백하고 no를 보냅니다. 이 장면에서는 accounts-2가 no를 보냅니다.",
        "하나라도 no면 코디네이터는 중단을 기록하고, 준비를 마친 accounts-1에 ROLLBACK PREPARED를 보냅니다.",
      ],
      note: {
        kind: "limit",
        text: "준비를 마친 참여자는 혼자 결정하지 못합니다. 다른 모든 참여자도 커밋하기로 했을 때만 커밋할 수 있어서, 결정은 코디네이터가 알려 줘야 합니다.",
      },
    },
    {
      title: "결정 전에 코디네이터가 죽으면",
      scene: SCENES.beforeDecision,
      body: [
        "두 참여자가 yes를 보낸 뒤 코디네이터가 결정을 기록하기 전에 죽었습니다. 참여자는 커밋인지 중단인지 알 방법이 없어 준비 상태로 잠금을 쥔 채 기다립니다.",
        "PREPARE TRANSACTION 뒤의 트랜잭션은 디스크에 저장되고 세션에서 떨어집니다. 이 항목의 검증에서 준비된 트랜잭션은 세션을 모두 끊어도, 서버를 SIGKILL로 죽였다 살려도 pg_prepared_xacts에 남고 행 잠금도 유지됐습니다.",
        "재시작한 코디네이터의 로그에는 결정이 없습니다. 커밋을 보낸 적이 없으므로 예제는 중단으로 처리하고(presumed abort) ROLLBACK PREPARED를 보냅니다.",
      ],
      note: {
        kind: "limit",
        text: "이 시뮬레이션에서 코디네이터가 3000ms 멈추면 두 참여자는 3800ms 동안 준비 상태로 잠금을 쥐고, 같은 행 쓰기는 3200ms를 기다립니다.",
      },
    },
    {
      title: "결정은 보내기 전에 로그에 남긴다",
      scene: SCENES.midCommit,
      body: [
        "코디네이터는 커밋을 보내기 전에 결정을 안정 저장소에 씁니다. 이 장면에서는 커밋 결정을 기록하고 accounts-1에만 COMMIT PREPARED를 보낸 뒤 죽었습니다.",
        "accounts-1은 커밋했고 accounts-2는 준비 상태로 기다립니다. 재시작한 코디네이터는 로그의 결정을 accounts-2에 다시 보내 둘 다 커밋됩니다. Kafka도 트랜잭션 로그에 prepare_commit을 쓴 뒤에는 그 트랜잭션이 반드시 커밋된다고 설명합니다.",
      ],
      note: {
        kind: "limit",
        text: "결정을 기록해도 코디네이터가 멈춘 동안 accounts-2는 잠금을 쥡니다. 같은 행을 바꾸려는 쓰기는 PostgreSQL 기본값(lock_timeout = 0)에서 끝없이 기다립니다.",
      },
    },
    {
      title: "기다리는 쪽은 lock_timeout으로 끊는다",
      scene: SCENES.lockTimeout,
      body: [
        "이 장면은 다른 쓰기의 lock_timeout을 1000ms로 둡니다. 이 시뮬레이션에서 쓰기는 코디네이터가 돌아오기 전에 실패합니다.",
        "이 항목의 검증에서 lock_timeout을 1초로 둔 세션은 같은 행 UPDATE가 lock timeout 오류로 끝났고, 다른 행 UPDATE는 막히지 않았습니다.",
      ],
      note: {
        kind: "cost",
        text: "쓰기는 기다리는 대신 오류를 받습니다. 참여자의 잠금은 그대로 남아 코디네이터가 돌아와야 풀립니다.",
      },
    },
    {
      title: "PostgreSQL에서는 먼저 켜야 한다",
      scene: SCENES.disabled,
      body: [
        "PostgreSQL의 max_prepared_transactions는 기본 0이고 서버를 재시작해야 바뀝니다. 이 장면은 두 참여자 모두 0으로 둡니다. 이 항목의 검증에서 0일 때 PREPARE TRANSACTION은 prepared transactions are disabled 오류를 내고 트랜잭션은 롤백됐습니다. 그래서 둘 다 no가 되고 코디네이터는 중단합니다.",
        "문서는 쓸 거라면 max_connections 이상으로 두라고 하고, 스탠바이는 프라이머리와 같거나 큰 값이어야 쿼리를 받습니다. gid는 200바이트 미만의 문자열 리터럴이고, 준비 중인 다른 트랜잭션과 겹치면 거절됩니다.",
      ],
    },
  ],
  en: [
    {
      title: "Commit together once everyone is prepared",
      scene: SCENES.commit,
      body: [
        "One transfer takes an amount out of accounts-1 and adds it to accounts-2. The changes on the two databases must commit together or be cancelled together.",
        "The coordinator sends PREPARE, and each participant runs PREPARE TRANSACTION, which keeps its change on disk, and votes yes. When every vote is yes, the coordinator writes the commit decision to its log and sends COMMIT PREPARED. A prepared change stays invisible to other sessions until it commits.",
      ],
      note: {
        kind: "cost",
        text: "A participant takes its locks before voting and holds them until phase 2 reaches it. In this simulation another write to the same row waits 200 ms, until COMMIT PREPARED reaches accounts-2.",
      },
    },
    {
      title: "One no vote rolls everyone back",
      scene: SCENES.voteNo,
      body: [
        "A participant whose PREPARE fails (a CHECK constraint, say) rolls back and votes no. In this scene accounts-2 votes no.",
        "With any no vote, the coordinator logs an abort and sends ROLLBACK PREPARED to accounts-1, which had prepared.",
      ],
      note: {
        kind: "limit",
        text: "A prepared participant can't decide on its own. It can commit only if every other participant also decided to commit, so the decision has to come from the coordinator.",
      },
    },
    {
      title: "When the coordinator dies before deciding",
      scene: SCENES.beforeDecision,
      body: [
        "Both participants voted yes, then the coordinator died before logging a decision. The participants have no way to know whether it committed or aborted, so they wait, prepared and holding their locks.",
        "After PREPARE TRANSACTION the transaction is stored on disk and detached from its session. In this entry's verification, a prepared transaction stayed in pg_prepared_xacts with its row lock after every session was ended and after the server was killed with SIGKILL and restarted.",
        "The restarted coordinator finds no decision in its log. It never sent Commit, so the example treats the transaction as aborted (presumed abort) and sends ROLLBACK PREPARED.",
      ],
      note: {
        kind: "limit",
        text: "In this simulation a 3000 ms coordinator outage keeps both participants prepared, holding locks, for 3800 ms, and a write to the same row waits 3200 ms.",
      },
    },
    {
      title: "Log the decision before sending it",
      scene: SCENES.midCommit,
      body: [
        "The coordinator writes its decision to stable storage before it sends Commit. In this scene it logs the commit decision, sends COMMIT PREPARED to accounts-1 only, and dies.",
        "accounts-1 has committed and accounts-2 waits, prepared. The restarted coordinator resends the logged decision to accounts-2, and both end up committed. Kafka likewise says that once prepare_commit is written to the transaction log, the transaction is guaranteed to be committed.",
      ],
      note: {
        kind: "limit",
        text: "Even with the decision logged, accounts-2 holds its lock while the coordinator is down. A write to the same row waits forever under PostgreSQL's default (lock_timeout = 0).",
      },
    },
    {
      title: "Bound the waiting side with lock_timeout",
      scene: SCENES.lockTimeout,
      body: [
        "This scene sets the other writer's lock_timeout to 1000 ms. In this simulation the write fails before the coordinator comes back.",
        "In this entry's verification, a session with lock_timeout at 1 second got a lock timeout error on an UPDATE of the same row, while an UPDATE of another row went through.",
      ],
      note: {
        kind: "cost",
        text: "The write gets an error instead of waiting. The participants' locks stay in place until the coordinator comes back.",
      },
    },
    {
      title: "Turn it on first in PostgreSQL",
      scene: SCENES.disabled,
      body: [
        "PostgreSQL's max_prepared_transactions defaults to 0 and changes only at server start. This scene leaves it at 0 on both participants. In this entry's verification at 0, PREPARE TRANSACTION failed with \"prepared transactions are disabled\" and the transaction was rolled back. So both vote no and the coordinator aborts.",
        "The docs suggest at least max_connections if you use it, and a standby needs the same or a higher value than its primary or it won't accept queries. The gid is a string literal shorter than 200 bytes, and a gid already used by another prepared transaction is rejected.",
      ],
    },
  ],
};
