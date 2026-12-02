import type { RunKey } from "@/entities/pattern/catalog/pessimistic-locking/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/pessimistic-locking.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 모두 research/verify/pessimistic-locking에서 실제 서버로 기록한 실행입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
  readonly scene: RunKey;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  wait: { db: "postgresql", scenario: "wait", isolation: "READ COMMITTED" },
  timeout: { db: "postgresql", scenario: "lock-timeout", isolation: "READ COMMITTED" },
  skipLocked: { db: "postgresql", scenario: "skip-locked", isolation: "READ COMMITTED" },
  scanned: { db: "mysql", scenario: "scope-no-index", isolation: "REPEATABLE READ" },
  innodbQueue: { db: "mysql", scenario: "skip-locked", isolation: "REPEATABLE READ" },
  repeatableRead: { db: "postgresql", scenario: "wait", isolation: "REPEATABLE READ" },
} as const satisfies Record<string, RunKey>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "SELECT ... FOR UPDATE",
        gloss:
          "읽은 행을 잠그는 조회입니다. 잠금은 커밋이나 롤백 때 풀리고, 그 행을 잠그려는 다른 트랜잭션은 그때까지 기다립니다.",
      },
      {
        term: "lock_timeout",
        gloss:
          "PostgreSQL에서 잠금을 기다리는 시간의 상한입니다. 기본값 0은 제한 없음이고, 넘으면 55P03으로 실패합니다.",
      },
      {
        term: "SKIP LOCKED",
        gloss:
          "다른 트랜잭션이 잠근 행을 기다리지 않고 건너뛰는 옵션입니다. 큐 같은 테이블에 씁니다.",
      },
      {
        term: "레코드 잠금",
        gloss:
          "InnoDB의 잠금 읽기, UPDATE, DELETE가 훑은 인덱스 레코드에 거는 잠금입니다. 조건에 맞지 않는 행도 훑었다면 잠깁니다.",
      },
      {
        term: "갭 잠금",
        gloss:
          "범위 조건에서 InnoDB가 행 사이 빈 구간까지 잠가, 그 구간에 행을 넣지 못하게 하는 잠금입니다.",
        slug: "gap-lock",
      },
      {
        term: "교착 상태",
        gloss:
          "트랜잭션들이 서로의 잠금을 기다려 진행하지 못하는 상태입니다. InnoDB는 ERROR 1213과 함께 한쪽 트랜잭션 전체를 되돌립니다.",
        slug: "deadlock",
      },
      {
        term: "40001",
        gloss:
          "PostgreSQL REPEATABLE READ에서 기다리던 쪽이 상대의 커밋 뒤 실패할 때 내는 SQLSTATE입니다. 메시지는 could not serialize access due to concurrent update입니다.",
      },
    ],
    chapters: [
      {
        keyword: "SELECT ... FOR UPDATE",
        title: "먼저 잠그고 기다리게 하기",
        scene: SCENES.wait,
        body: [
          "읽은 값으로 판단하고 같은 트랜잭션에서 고칠 때, **SELECT ... FOR UPDATE**로 그 행을 먼저 잠급니다. 잔액을 확인하고 이체하는 경우입니다. 잠금은 커밋이나 롤백 때 풀립니다.",
          "이 장면은 PostgreSQL 17.12 READ COMMITTED에서 기록한 실행이고, T1은 잠금을 1.5초 쥔 뒤 30을 빼고 커밋합니다. T2의 SELECT ... FOR UPDATE는 T1의 커밋까지 약 1.9초 기다린 뒤 T1이 쓴 잔액 70을 읽었습니다. 최종 잔액은 두 차감이 모두 반영된 40이었고, MySQL 8.4 InnoDB에서도 같았습니다.",
        ],
        note: {
          kind: "limit",
          text: "기다리는 시간의 기본 상한은 PostgreSQL lock_timeout이 0(제한 없음), InnoDB __innodb_lock_wait_timeout__이 50초입니다. 그렇다면 잠금을 오래 쥔 트랜잭션 뒤에서 한없이 기다리지 않으려면 어떻게 할까요?",
        },
      },
      {
        keyword: "lock_timeout",
        title: "기다리는 시간에 상한 두기",
        scene: SCENES.timeout,
        body: [
          "이 장면은 T2가 SET LOCAL로 **lock_timeout**을 1초로 두고 FOR UPDATE를 보낸 PostgreSQL 17.12 READ COMMITTED 실행입니다. T2는 1초 만에 SQLSTATE 55P03 canceling statement due to lock timeout으로 실패했습니다. InnoDB는 상한을 1초로 두자 ERROR 1205 Lock wait timeout exceeded로 1초 만에 실패했습니다.",
          "PostgreSQL 문서는 lock_timeout을 postgresql.conf에 두지 말라고 하므로, 역할이나 트랜잭션(SET LOCAL) 단위로 정합니다.",
        ],
        note: {
          kind: "cost",
          text: "실패 뒤 남는 상태가 DB마다 다릅니다. PostgreSQL은 트랜잭션 전체가 실패 상태가 되어 다음 SELECT가 25P02로 거부됐고, InnoDB는 기다린 문장만 되돌려 다음 SELECT가 정상 실행됐습니다. InnoDB도 교착 상태(1213)나 __innodb_rollback_on_timeout__을 켠 타임아웃에서는 트랜잭션 전체를 되돌립니다. Jakarta Persistence는 이 차이를 PessimisticLockException(트랜잭션 롤백)과 LockTimeoutException(문장만 롤백)으로 나눕니다. 그렇다면 아예 기다리지 않는 방법은 없을까요?",
        },
      },
      {
        keyword: "SKIP LOCKED",
        title: "기다리지 않고 건너뛰기",
        scene: SCENES.skipLocked,
        body: [
          'NOWAIT와 SKIP LOCKED는 기다리지 않습니다. 실행 결과 __NOWAIT__는 PostgreSQL에서 55P03 could not obtain lock on row in relation "accounts", MySQL 8.4.13에서 ERROR 3572로 바로 실패했습니다.',
          "**SKIP LOCKED**는 다른 트랜잭션이 잠근 행을 건너뜁니다. 이 장면은 두 작업자가 jobs 테이블에서 ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED로 일감을 가져가는 PostgreSQL 17.12 READ COMMITTED 실행입니다. T2는 기다리지 않고 다음 일감인 2번을 받았고, MySQL에서도 같았습니다.",
        ],
        note: {
          kind: "cost",
          text: "SKIP LOCKED는 잠긴 행을 빼고 돌려주므로 데이터가 일관되지 않게 보입니다. 두 DB 문서 모두 일반 트랜잭션 작업에는 맞지 않고 큐 같은 테이블에만 쓰라고 합니다. 그렇다면 FOR UPDATE는 조회가 돌려준 행만 잠글까요?",
        },
      },
      {
        keyword: "레코드 잠금",
        title: "훑은 행까지 잠그는 InnoDB",
        scene: SCENES.scanned,
        body: [
          "InnoDB는 조회가 훑은 인덱스 레코드에 **레코드 잠금**을 겁니다. WHERE 조건에 맞지 않는 행도 훑었다면 잠기고, 맞는 인덱스가 없으면 테이블의 모든 행이 잠깁니다.",
          "이 장면은 MySQL 8.4.13 REPEATABLE READ에서 T1이 인덱스 없는 owner 컬럼으로 alice 행을 FOR UPDATE한 실행입니다. T2가 bob 행에 보낸 FOR UPDATE NOWAIT가 3572로 실패했습니다. owner에 인덱스를 두거나 READ COMMITTED에서는 실패하지 않았고, PostgreSQL은 두 경우 모두 성공했습니다.",
        ],
        note: {
          kind: "cost",
          text: "조건에 맞는 인덱스가 없으면 다른 행을 잠그려는 요청까지 막힙니다. 범위 조건에서는 행 사이 빈 구간까지 잠그는 **갭 잠금**이 걸립니다. 그렇다면 SKIP LOCKED로 서로 다른 일감을 받은 큐 작업자끼리는 막히지 않을까요?",
        },
      },
      {
        keyword: "교착 상태",
        title: "InnoDB 기본 수준에서도 서로 막히는 큐 작업자",
        scene: SCENES.innodbQueue,
        body: [
          "이 장면은 3장과 같은 SKIP LOCKED 큐를 MySQL 8.4.13 REPEATABLE READ에서 기록한 실행입니다. 서로 다른 일감을 받은 뒤에도 T2의 UPDATE jobs SET status = 'done'이 T1의 커밋까지 기다렸습니다.",
          "SKIP LOCKED 없이 FOR UPDATE로 기다리던 T2는 T1이 status를 고치자 ERROR 1213 **교착 상태**로 되돌려졌습니다. READ COMMITTED에서는 SKIP LOCKED 뒤의 UPDATE가 기다리지 않았고, FOR UPDATE로 기다린 T2는 교착 없이 2번 일감을 받았습니다. PostgreSQL READ COMMITTED도 같았습니다.",
        ],
        note: {
          kind: "cost",
          text: "InnoDB REPEATABLE READ에서는 SKIP LOCKED로 다른 일감을 받아도 작업자가 서로 기다릴 수 있습니다. 그렇다면 PostgreSQL에서 [격리 수준](isolation-levels)을 REPEATABLE READ로 올리면 FOR UPDATE로 기다리던 쪽은 어떻게 될까요?",
        },
      },
      {
        keyword: "40001",
        title: "PostgreSQL REPEATABLE READ에서 기다린 끝의 실패",
        scene: SCENES.repeatableRead,
        body: [
          "이 장면은 1장과 같은 순서를 PostgreSQL 17.12 REPEATABLE READ에서 기록한 실행입니다. FOR UPDATE로 기다리던 T2는 T1의 커밋 뒤 **40001** could not serialize access due to concurrent update로 실패했고, 최종 잔액은 T1의 차감만 반영된 70이었습니다.",
        ],
        note: {
          kind: "cost",
          text: "FOR UPDATE로 기다리는 흐름은 READ COMMITTED에서 돌리거나 재시도를 둡니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "SELECT ... FOR UPDATE",
        gloss:
          "A query that locks the rows it reads. The lock is released at commit or rollback, and other transactions that try to lock those rows wait until then.",
      },
      {
        term: "lock_timeout",
        gloss:
          "PostgreSQL's limit on how long to wait for a lock. The default 0 means no limit; past the limit the statement fails with 55P03.",
      },
      {
        term: "SKIP LOCKED",
        gloss:
          "An option that passes over rows another transaction has locked instead of waiting. It is meant for queue-like tables.",
      },
      {
        term: "Record lock",
        gloss:
          "The lock InnoDB locking reads, UPDATE and DELETE set on every index record they scan. Rows the condition rejects are locked too if they were scanned.",
      },
      {
        term: "Gap lock",
        gloss:
          "With a range condition, InnoDB also locks the space between rows, so no row can be inserted there.",
        slug: "gap-lock",
      },
      {
        term: "Deadlock",
        gloss:
          "Transactions wait for each other's locks and none can go on. InnoDB rolls one whole transaction back with ERROR 1213.",
        slug: "deadlock",
      },
      {
        term: "40001",
        gloss:
          "The SQLSTATE PostgreSQL REPEATABLE READ returns when a waiting transaction fails after the other one commits, with the message could not serialize access due to concurrent update.",
      },
    ],
    chapters: [
      {
        keyword: "SELECT ... FOR UPDATE",
        title: "Lock first, make the others wait",
        scene: SCENES.wait,
        body: [
          "When you decide from what you read and change it in the same transaction, lock the row first with **SELECT ... FOR UPDATE**. An example is checking a balance before a transfer. The lock is released at commit or rollback.",
          "This scene was recorded on PostgreSQL 17.12 at READ COMMITTED, and T1 holds the lock for 1.5 s before it subtracts 30 and commits. T2's SELECT ... FOR UPDATE waited about 1.9 s for T1 to commit, then read the balance of 70 that T1 had written. The final balance was 40, with both deductions applied, and MySQL 8.4 InnoDB behaved the same.",
        ],
        note: {
          kind: "limit",
          text: "By default PostgreSQL's lock_timeout is 0 (no limit) and InnoDB's __innodb_lock_wait_timeout__ is 50 seconds. So how do you avoid waiting without end behind a transaction that holds its lock for long?",
        },
      },
      {
        keyword: "lock_timeout",
        title: "Put a limit on the wait",
        scene: SCENES.timeout,
        body: [
          "This scene is the PostgreSQL 17.12 READ COMMITTED run where T2 sets **lock_timeout** to 1 s with SET LOCAL before its FOR UPDATE. T2 failed after 1 s with SQLSTATE 55P03, canceling statement due to lock timeout. InnoDB with a 1 s limit failed after 1 s with ERROR 1205, Lock wait timeout exceeded.",
          "The PostgreSQL docs advise against setting lock_timeout in postgresql.conf, so set it per role or per transaction (SET LOCAL).",
        ],
        note: {
          kind: "cost",
          text: "What a failed lock leaves behind differs by database. PostgreSQL put the whole transaction into the failed state and rejected the next SELECT with 25P02; InnoDB rolled back only the waiting statement and ran the next SELECT normally. InnoDB also rolls back the whole transaction on a deadlock (1213), or on a timeout with __innodb_rollback_on_timeout__ on. Jakarta Persistence separates the two cases as PessimisticLockException (transaction rolled back) and LockTimeoutException (statement rolled back). So is there a way not to wait at all?",
        },
      },
      {
        keyword: "SKIP LOCKED",
        title: "Skip instead of waiting",
        scene: SCENES.skipLocked,
        body: [
          'NOWAIT and SKIP LOCKED don\'t wait. In the recorded runs __NOWAIT__ failed at once, with 55P03, could not obtain lock on row in relation "accounts" on PostgreSQL and ERROR 3572 on MySQL 8.4.13.',
          "**SKIP LOCKED** passes over rows that another transaction has locked. This scene is the PostgreSQL 17.12 READ COMMITTED run where two workers take jobs with ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED. T2 did not wait and got the next job, job 2, and MySQL behaved the same.",
        ],
        note: {
          kind: "cost",
          text: "SKIP LOCKED leaves locked rows out, so it returns an inconsistent view of the data. Both databases' docs say it is not suitable for general transactional work and is meant for queue-like tables. So does FOR UPDATE lock only the rows the query returns?",
        },
      },
      {
        keyword: "Record lock",
        title: "InnoDB locks the rows it scans",
        scene: SCENES.scanned,
        body: [
          "InnoDB sets a **record lock** on every index record a query scans. Rows that the WHERE clause rejects are locked too if they were scanned, and with no suitable index every row of the table is locked.",
          "This scene was recorded on MySQL 8.4.13 at REPEATABLE READ, with T1 locking alice's row through the unindexed owner column with FOR UPDATE. T2's FOR UPDATE NOWAIT on bob's row failed with 3572. It succeeded with an index on owner or at READ COMMITTED, and PostgreSQL succeeded in both cases.",
        ],
        note: {
          kind: "cost",
          text: "Without an index that fits the condition, requests for other rows are blocked too. Range conditions also take a **gap lock** on the space between rows. So do queue workers that got different jobs through SKIP LOCKED stay out of each other's way?",
        },
      },
      {
        keyword: "Deadlock",
        title: "At InnoDB's default level, queue workers still block each other",
        scene: SCENES.innodbQueue,
        body: [
          "This scene records the SKIP LOCKED queue of chapter 3 on MySQL 8.4.13 at REPEATABLE READ. After the two workers got different jobs, T2's UPDATE jobs SET status = 'done' still waited for T1 to commit.",
          "Without SKIP LOCKED, T2 was waiting on FOR UPDATE when T1 changed status, and InnoDB rolled T2 back with ERROR 1213, a **deadlock**. At READ COMMITTED the UPDATE after SKIP LOCKED did not wait, and T2 waiting on FOR UPDATE got job 2 without a deadlock. PostgreSQL READ COMMITTED behaved the same.",
        ],
        note: {
          kind: "cost",
          text: "At InnoDB REPEATABLE READ, workers can wait for each other even after SKIP LOCKED gave them different jobs. So what happens to the transaction waiting on FOR UPDATE if PostgreSQL's [isolation level](isolation-levels) goes up to REPEATABLE READ?",
        },
      },
      {
        keyword: "40001",
        title: "At PostgreSQL REPEATABLE READ the wait ends in failure",
        scene: SCENES.repeatableRead,
        body: [
          "This scene records the order of chapter 1 on PostgreSQL 17.12 at REPEATABLE READ. T2, waiting on FOR UPDATE, failed after T1's commit with **40001**, could not serialize access due to concurrent update, and the final balance was 70, with only T1's deduction applied.",
        ],
        note: {
          kind: "cost",
          text: "Run FOR UPDATE flows at READ COMMITTED or add a retry.",
        },
      },
    ],
  },
};
