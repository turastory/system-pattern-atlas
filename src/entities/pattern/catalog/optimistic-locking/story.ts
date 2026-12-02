import {
  DEFAULT_PARAMS,
  type ContentionParams,
  type RunKey,
  type Strategy,
} from "@/entities/pattern/catalog/optimistic-locking/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/optimistic-locking.tsv (guide.ts와 같은 주장만 씁니다)
// 1~3장은 research/verify/optimistic-locking에서 실제 서버로 기록한 실행이고,
// 4~5장은 simulation.ts의 경합 모델입니다("이 시뮬레이션에서").

/** A chapter's scene: a recorded run replayed step by step, or one run of the contention model. */
export type StoryScene =
  | { readonly kind: "recorded"; readonly run: RunKey }
  | {
      readonly kind: "model";
      readonly params: ContentionParams;
      readonly lanes: readonly Strategy[];
    };

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: StoryScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  zeroRows: {
    kind: "recorded",
    run: { db: "postgresql", scenario: "committed-first", isolation: "READ COMMITTED" },
  },
  inFlight: {
    kind: "recorded",
    run: { db: "postgresql", scenario: "in-flight", isolation: "READ COMMITTED" },
  },
  repeatableRead: {
    kind: "recorded",
    run: { db: "postgresql", scenario: "committed-first", isolation: "REPEATABLE READ" },
  },
  spread: {
    kind: "model",
    params: { ...DEFAULT_PARAMS, writers: 8, arrivalSpreadMs: 5000 },
    lanes: ["optimistic"],
  },
  crowded: {
    kind: "model",
    params: { ...DEFAULT_PARAMS, writers: 16 },
    lanes: ["optimistic", "pessimistic"],
  },
} as const satisfies Record<string, StoryScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "낙관적 잠금",
        gloss:
          "읽는 동안 잠그지 않고, 쓸 때 읽은 버전이 그대로인지 비교해 그대로일 때만 쓰는 방식입니다.",
      },
      {
        term: "행 잠금",
        gloss:
          "UPDATE가 고치는 행에 잡는 잠금입니다. 커밋 전 쓰기가 있으면 같은 행을 고치는 다른 UPDATE가 기다립니다.",
      },
      {
        term: "40001",
        gloss:
          "PostgreSQL REPEATABLE READ가 동시 갱신을 거부할 때 내는 SQLSTATE입니다. 메시지는 could not serialize access due to concurrent update입니다.",
      },
      {
        term: "경합",
        gloss:
          "여러 작성자가 같은 레코드를 함께 고치려는 정도입니다. 경합이 심할수록 충돌이 잦습니다.",
      },
      {
        term: "Full Jitter",
        gloss: "재시도 대기 시간을 0부터 백오프 값 사이에서 무작위로 고르는 방식입니다.",
        slug: "jitter",
      },
    ],
    chapters: [
      {
        keyword: "낙관적 잠금",
        title: "버전이 맞을 때만 쓰기",
        scene: SCENES.zeroRows,
        body: [
          "**낙관적 잠금**은 레코드에 버전 값을 두고, 읽을 때 받은 버전이 그대로일 때만 쓰면서 버전을 올립니다. SQL에서는 UPDATE ... WHERE id = 1 AND version = 1처럼 읽은 버전을 조건에 넣습니다.",
          "이 장면은 PostgreSQL 17.12 READ COMMITTED에서 기록한 실행입니다. T1과 T2가 모두 버전 1을 읽고, T1이 먼저 쓰고 커밋합니다. T2의 UPDATE는 오류 없이 0행을 바꿨습니다. T2가 새 트랜잭션에서 다시 읽은 재시도는 버전 2를 읽고 이겨 최종 버전이 3이 됐습니다.",
          "MySQL 8.4 InnoDB REPEATABLE READ와 READ COMMITTED에서도 0행이었습니다. MySQL은 기본으로 실제로 바뀐 행 수를 돌려주고, __CLIENT_FOUND_ROWS__를 켜면 조건에 맞은 행 수를 돌려줍니다. 버전을 매번 올리면 두 값이 같습니다.",
        ],
        note: {
          kind: "cost",
          text: "버전이 맞지 않는 UPDATE는 오류가 아니라 0행 변경으로 끝나므로, 바뀐 행 수를 반드시 확인합니다. 그렇다면 T1이 아직 커밋하지 않았을 때 T2가 쓰면 어떻게 될까요?",
        },
      },
      {
        keyword: "행 잠금",
        title: "상대가 커밋 전이면 먼저 기다리기",
        scene: SCENES.inFlight,
        body: [
          "UPDATE 자체는 고치는 행에 **행 잠금**을 잡습니다. 그래서 T1의 쓰기가 커밋 전이면 T2의 UPDATE는 T1을 기다립니다.",
          "이 장면은 PostgreSQL 17.12 READ COMMITTED에서 T1이 커밋하기 전에 T2가 쓴 실행입니다. T2의 UPDATE는 약 1.35초 기다렸다가, T1이 커밋하자 0행을 바꿨습니다. PostgreSQL READ COMMITTED는 기다린 뒤 새 버전의 행으로 WHERE를 다시 평가합니다. MySQL 8.4 InnoDB REPEATABLE READ와 READ COMMITTED에서도 기다린 뒤 0행이었습니다.",
        ],
        note: {
          kind: "cost",
          text: "잠그지 않는 구간은 읽기부터 쓰기 직전까지이므로, 쓴 뒤에는 바로 커밋합니다. 그렇다면 [격리 수준](isolation-levels)을 REPEATABLE READ로 올리면 결과가 달라질까요?",
        },
      },
      {
        keyword: "40001",
        title: "REPEATABLE READ에서 오류로 나는 충돌",
        scene: SCENES.repeatableRead,
        body: [
          "이 장면은 1장과 같은 순서를 PostgreSQL 17.12 REPEATABLE READ에서 기록한 실행입니다. T2의 UPDATE가 0행 변경 대신 **40001** could not serialize access due to concurrent update로 실패했습니다. T1이 커밋 전이었던 실행에서도 같은 오류가 났습니다.",
          "모든 실행에서 새 트랜잭션의 재시도가 버전 2를 읽고 이겨 최종 버전이 3이 됐습니다.",
        ],
        note: {
          kind: "cost",
          text: "0행과 40001을 모두 충돌로 다루고, 새 트랜잭션에서 다시 읽어야 합니다. 그렇다면 이런 충돌은 얼마나 자주 날까요?",
        },
      },
      {
        keyword: "경합",
        title: "충돌이 드물 때 아무도 기다리지 않는 쓰기",
        scene: SCENES.spread,
        body: [
          "읽는 동안 아무것도 잠그지 않으므로 다른 요청이 기다리지 않습니다. Jakarta Persistence 명세도 낙관적 잠금이 보통 중간 정도의 **경합**에 맞다고 씁니다.",
          "이 장면부터는 DB 실행이 아니라 예제 코드의 applyIfVersion과 retryDelayMs로 돌린 모델입니다. 이 시뮬레이션에서 작업 200ms인 작성자 8명이 5초에 걸쳐 나눠 도착하면 충돌이 한 번도 없었습니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 레코드에 쓰기가 몰리면 한 번에 한 작성자만 이기고, 나머지는 읽기와 작업을 다시 합니다. 그렇다면 작성자가 한꺼번에 몰리면 다시 하는 일은 얼마나 늘어날까요?",
        },
      },
      {
        keyword: "Full Jitter",
        title: "쓰기가 몰리면 쌓이는 재시도",
        scene: SCENES.crowded,
        body: [
          "Marc Brooker(AWS)는 작성자 N명이 경합하면 한 라운드에 하나씩 성공해 시스템 전체 작업이 N²으로 는다고 설명합니다. 이 시뮬레이션에서 작업 200ms인 작성자 16명이 100ms 안에 몰리면 충돌이 62번 나고 9명이 5번 시도 끝에 포기했습니다. 아래 줄은 같은 도착 시각으로 행을 먼저 잠근 [비관적 잠금](pessimistic-locking)입니다. 이 시뮬레이션에서 충돌 없이 줄을 섰고 가장 오래 기다린 작성자가 2.9초를 기다렸습니다.",
          "이 장면의 [재시도](retry)는 최대 5번 시도하고, 백오프 기준 50ms의 **Full Jitter**로 기다립니다. 같은 간격으로 다시 시도하면 같은 작성자들이 다시 부딪힙니다. Brooker의 시뮬레이션에서 경합하는 클라이언트 100개에 Full Jitter를 쓰자 지터 없는 [지수 백오프](exponential-backoff)보다 호출 수가 절반 넘게 줄었습니다.",
        ],
        note: {
          kind: "cost",
          text: "상한에 닿은 작성자는 포기합니다. 409나 412로 충돌을 알려 사용자가 새 값을 보고 다시 결정하게 합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Optimistic locking",
        gloss:
          "Nothing is locked while reading; a write goes through only if the version read is still there.",
      },
      {
        term: "Row lock",
        gloss:
          "The lock an UPDATE takes on the row it changes. While a write is uncommitted, another UPDATE of the same row waits.",
      },
      {
        term: "40001",
        gloss:
          "The SQLSTATE PostgreSQL REPEATABLE READ returns when it rejects a concurrent update, with the message could not serialize access due to concurrent update.",
      },
      {
        term: "Contention",
        gloss:
          "How much writers try to change the same record at the same time. The more contention, the more conflicts.",
      },
      {
        term: "Full Jitter",
        gloss: "Picks each retry wait at random between 0 and the backoff value.",
        slug: "jitter",
      },
    ],
    chapters: [
      {
        keyword: "Optimistic locking",
        title: "Write only if the version still matches",
        scene: SCENES.zeroRows,
        body: [
          "With **optimistic locking** the record carries a version, and a write goes through only if the version read is still there, bumping it as it writes. In SQL the version read goes into the condition, as in UPDATE ... WHERE id = 1 AND version = 1.",
          "This scene was recorded on PostgreSQL 17.12 at READ COMMITTED. T1 and T2 both read version 1, and T1 writes and commits first. T2's UPDATE changed 0 rows without an error. T2's retry in a new transaction read version 2 and won, ending at version 3.",
          "MySQL 8.4 InnoDB at REPEATABLE READ and READ COMMITTED also changed 0 rows. MySQL returns the number of rows actually changed by default, and the number of matched rows with __CLIENT_FOUND_ROWS__. When every write bumps the version, the two are the same.",
        ],
        note: {
          kind: "cost",
          text: "An UPDATE whose version doesn't match ends with 0 rows changed, not with an error, so always check the affected row count. So what happens if T2 writes before T1 has committed?",
        },
      },
      {
        keyword: "Row lock",
        title: "If the other writer hasn't committed, the UPDATE waits first",
        scene: SCENES.inFlight,
        body: [
          "The UPDATE itself takes a **row lock** on the row it changes. So while T1's write is uncommitted, T2's UPDATE waits for T1.",
          "This scene was recorded on PostgreSQL 17.12 at READ COMMITTED, with T2 writing before T1 committed. T2's UPDATE waited about 1.35 s and changed 0 rows once T1 committed. PostgreSQL READ COMMITTED re-evaluates the WHERE clause against the updated row after the wait. MySQL 8.4 InnoDB at REPEATABLE READ and READ COMMITTED also waited, then changed 0 rows.",
        ],
        note: {
          kind: "cost",
          text: "Only the stretch from the read to the write is lock-free, so commit right after writing. So does the result change if the [isolation level](isolation-levels) goes up to REPEATABLE READ?",
        },
      },
      {
        keyword: "40001",
        title: "At REPEATABLE READ the conflict is an error",
        scene: SCENES.repeatableRead,
        body: [
          "This scene records the order of chapter 1 on PostgreSQL 17.12 at REPEATABLE READ. T2's UPDATE failed with **40001**, could not serialize access due to concurrent update, instead of changing 0 rows. The run where T1 hadn't committed yet failed with the same error.",
          "In every recorded run the retry in a new transaction read version 2 and won, ending at version 3.",
        ],
        note: {
          kind: "cost",
          text: "Treat both 0 rows and 40001 as a conflict, and read again in a new transaction. So how often do such conflicts happen?",
        },
      },
      {
        keyword: "Contention",
        title: "When conflicts are rare, nobody waits",
        scene: SCENES.spread,
        body: [
          "Nothing is locked while reading, so other requests don't wait. The Jakarta Persistence specification also says optimistic locking is typically appropriate for moderate **contention**.",
          "From this scene on, the runs come from a model built on the example's applyIfVersion and retryDelayMs, not from a database. In this simulation, eight writers with 200 ms of work arriving spread over 5 seconds had no conflicts at all.",
        ],
        note: {
          kind: "limit",
          text: "When writes pile onto the same record, only one writer wins each time, and the rest redo their read and their work. So how much redone work piles up when the writers all arrive at once?",
        },
      },
      {
        keyword: "Full Jitter",
        title: "Under contention, redone work piles up",
        scene: SCENES.crowded,
        body: [
          "Marc Brooker (AWS) explains that with N contending writers one succeeds per round, so the total work grows with N². In this simulation, 16 writers with 200 ms of work arriving within 100 ms hit 62 conflicts, and 9 of them gave up after 5 attempts. The lower lane is [pessimistic locking](pessimistic-locking) with the same arrivals, locking the row first. In this simulation it queued the writers without conflicts, and the longest wait was 2.9 s.",
          "The [retries](retry) in this scene stop after 5 attempts and wait with **Full Jitter** on a 50 ms backoff base. Retrying at the same interval makes the same writers collide again. In Brooker's simulation with 100 contending clients, Full Jitter cut the call count by more than half compared to un-jittered [exponential backoff](exponential-backoff).",
        ],
        note: {
          kind: "cost",
          text: "A writer that reaches the cap gives up. Report the conflict with 409 or 412 so the user can look at the new value and decide again.",
        },
      },
    ],
  },
};
