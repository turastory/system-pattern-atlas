import type { RunKey } from "@/entities/pattern/catalog/lost-update/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/lost-update.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 research/verify/lost-update/results.tsv에 기록한 실제 실행을 재생합니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation loops. */
  readonly scene: RunKey;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  plain: { db: "postgresql", isolation: "READ COMMITTED", fix: "plain" },
  pgRepeatable: { db: "postgresql", isolation: "REPEATABLE READ", fix: "plain" },
  innodbRepeatable: { db: "mysql", isolation: "REPEATABLE READ", fix: "plain" },
  atomic: { db: "postgresql", isolation: "READ COMMITTED", fix: "atomic" },
  forUpdate: { db: "postgresql", isolation: "READ COMMITTED", fix: "for-update" },
  version: { db: "postgresql", isolation: "READ COMMITTED", fix: "version" },
} as const satisfies Record<string, RunKey>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "갱신 손실",
        gloss:
          "두 트랜잭션이 같은 값을 읽고 각자 계산해 쓰면서, 먼저 커밋한 쪽의 변경이 사라지는 일입니다.",
      },
      {
        term: "first-committer-wins",
        gloss:
          "같은 행을 동시에 고친 트랜잭션 중 먼저 커밋한 쪽만 남기는 스냅샷 격리의 규칙입니다. 나중 쪽은 되돌려집니다.",
      },
      {
        term: "일관된 읽기",
        gloss:
          "consistent read. InnoDB가 트랜잭션 안의 SELECT에 스냅샷을 보여 주는 방식입니다. UPDATE 같은 DML에는 꼭 적용되지 않습니다.",
      },
      {
        term: "원자적 UPDATE",
        gloss: "읽은 값 대신 DB가 현재 값에 연산을 적용하는 UPDATE 한 문장입니다.",
      },
      {
        term: "FOR UPDATE",
        gloss:
          "SELECT가 읽은 행을 잠그는 절입니다. 같은 행을 잠그려는 다른 트랜잭션은 커밋까지 기다립니다.",
        slug: "pessimistic-locking",
      },
      {
        term: "낙관적 잠금",
        gloss:
          "읽을 때 잠그지 않고, 쓸 때 읽은 버전이 그대로인지 확인하는 방식입니다. 바뀌었으면 0행을 바꿉니다.",
        slug: "optimistic-locking",
      },
    ],
    chapters: [
      {
        keyword: "갱신 손실",
        title: "읽은 값으로 계산해 쓰기",
        scene: SCENES.plain,
        body: [
          "두 트랜잭션이 같은 카운터를 읽고, 애플리케이션이 읽은 값에 1을 더해 씁니다. Berenson 등은 1995년 논문에서 T1이 x를 읽고, T2가 x를 고친 뒤, T1이 처음 읽은 값으로 x를 고쳐 커밋하는 순서를 **갱신 손실**(P4 Lost Update)로 정의했습니다.",
          "이 장면은 PostgreSQL 17.12의 기본 [격리 수준](isolation-levels)인 READ COMMITTED에서 관찰한 실행입니다. 두 트랜잭션이 0을 읽었고, T2의 UPDATE는 T1의 행 잠금을 기다린 뒤 1을 썼습니다. 둘 다 커밋했지만 카운터는 2가 아니라 1입니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 논문은 이 현상이 READ COMMITTED에서 가능하다고 보였습니다. MySQL 8.4.13 InnoDB의 READ COMMITTED에서도 카운터는 1이었습니다. 그렇다면 격리 수준을 올리면 막을 수 있을까요?",
        },
      },
      {
        keyword: "first-committer-wins",
        title: "나중 쓰기를 되돌리는 PostgreSQL REPEATABLE READ",
        scene: SCENES.pgRepeatable,
        body: [
          "같은 논문은 [스냅샷 격리](snapshot-isolation)의 **first-committer-wins** 규칙이 이 현상을 막는다고 보였습니다. 이 장면은 같은 순서를 PostgreSQL 17.12 REPEATABLE READ에서 관찰한 실행입니다.",
          "T2의 UPDATE가 T1의 커밋까지 기다린 뒤 SQLSTATE 40001, could not serialize access due to concurrent update로 실패했습니다. value = value + 1, FOR UPDATE, 버전 비교도 이 수준과 SERIALIZABLE에서는 같은 오류가 났습니다.",
        ],
        note: {
          kind: "cost",
          text: "애플리케이션은 되돌려진 트랜잭션 전체를 처음부터 다시 실행해야 합니다. 그렇다면 같은 이름의 수준인 MySQL InnoDB REPEATABLE READ도 막을까요?",
        },
      },
      {
        keyword: "일관된 읽기",
        title: "감지하지 않는 InnoDB REPEATABLE READ",
        scene: SCENES.innodbRepeatable,
        body: [
          "MySQL InnoDB의 기본 수준은 REPEATABLE READ입니다. 이 장면은 MySQL 8.4.13 REPEATABLE READ에서 관찰한 실행입니다. T2의 UPDATE는 T1의 커밋을 기다린 뒤 1을 썼고, 둘 다 커밋해 카운터는 1입니다.",
          "MySQL 문서에 따르면 InnoDB의 **일관된 읽기(consistent read)** 스냅샷은 트랜잭션 안의 SELECT에 적용되고 DML에는 꼭 적용되지 않습니다. UPDATE는 다른 트랜잭션이 막 커밋한 행을 고칠 수 있으므로, 읽은 뒤 바뀌었는지 확인하지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 수준 이름도 DB마다 다릅니다. Hermitage 표에서 InnoDB는 SERIALIZABLE에서만 갱신 손실을 막습니다. 그렇다면 애플리케이션이 읽은 값을 아예 쓰지 않으면 어떨까요?",
        },
      },
      {
        keyword: "원자적 UPDATE",
        title: "DB가 현재 값에 더하기",
        scene: SCENES.atomic,
        body: [
          "읽은 값을 쓰지 않고 **원자적 UPDATE**인 UPDATE counters SET value = value + 1로 씁니다. 이 장면은 PostgreSQL 17.12 READ COMMITTED에서 관찰한 실행이고, 앞의 SELECT는 그대로 두되 읽은 값은 쓰지 않습니다.",
          "T2의 UPDATE가 T1의 커밋을 기다린 뒤 1에 더해 카운터가 2가 됐습니다. PostgreSQL READ COMMITTED의 두 번째 UPDATE는 첫 갱신자의 커밋을 기다린 뒤 갱신된 행 버전에 연산을 적용합니다. MySQL 8.4.13 InnoDB의 READ COMMITTED와 REPEATABLE READ에서도 2가 됐습니다.",
          "재고가 0 아래로 내려가면 안 되는 조건은 WHERE stock >= 1처럼 문장에 넣고, 바뀐 행 수로 성공을 판단합니다.",
        ],
        note: {
          kind: "limit",
          text: "새 값을 SQL 식으로 쓸 수 있을 때만 됩니다. 그렇다면 애플리케이션에서 계산해야 하는 값은 어떻게 지킬까요?",
        },
      },
      {
        keyword: "FOR UPDATE",
        title: "읽을 때 잠그기",
        scene: SCENES.forUpdate,
        body: [
          "애플리케이션 계산이 필요하면 SELECT ... **FOR UPDATE**로 읽습니다. 이 장면은 PostgreSQL 17.12 READ COMMITTED에서 관찰한 실행입니다. T2의 FOR UPDATE가 T1의 커밋까지 기다린 뒤 1을 읽어 2를 썼습니다. MySQL 8.4.13 InnoDB의 세 수준에서도 같았습니다.",
          "MySQL 문서도 카운터를 읽고 올릴 때 FOR UPDATE로 읽은 뒤 올리라고 합니다.",
        ],
        note: {
          kind: "cost",
          text: "잠금은 커밋까지 유지되므로 트랜잭션 안에서 외부 호출을 하지 않습니다. 대기를 제한하려면 PostgreSQL은 __lock_timeout__(55P03), InnoDB는 __innodb_lock_wait_timeout__(기본 50초)을 씁니다. 그렇다면 읽을 때는 잠그지 않고, 쓸 때 그사이 바뀌었는지만 확인하면 어떨까요?",
        },
      },
      {
        keyword: "낙관적 잠금",
        title: "버전이 그대로일 때만 쓰기",
        scene: SCENES.version,
        body: [
          "버전 컬럼을 함께 읽고, 읽은 버전이 그대로일 때만 씁니다(UPDATE ... WHERE id = 1 AND version = 0). 읽을 때는 잠그지 않습니다. 이 방식이 **낙관적 잠금**입니다.",
          "이 장면은 PostgreSQL 17.12 READ COMMITTED에서 관찰한 실행입니다. T2의 UPDATE는 T1의 커밋을 기다린 뒤 0행을 바꿨고, 카운터는 T1이 쓴 1입니다. MySQL 8.4.13 InnoDB의 READ COMMITTED와 REPEATABLE READ에서도 0행이었습니다.",
          "읽기와 쓰기가 다른 요청에 있어도 됩니다. Ruby on Rails의 Active Record는 __lock_version__ 컬럼이 있으면 저장할 때마다 올리고, 그사이 다른 쪽이 저장했으면 ActiveRecord::StaleObjectError를 냅니다.",
        ],
        note: {
          kind: "cost",
          text: "오류가 나지 않으므로 바뀐 행 수를 반드시 확인하고, 0이면 다시 읽어 재시도하거나 사용자에게 알립니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Lost update",
        gloss:
          "Two transactions read the same value and each write a result computed from it, so the change that committed first disappears.",
      },
      {
        term: "First-committer-wins",
        gloss:
          "The snapshot isolation rule that keeps only the first transaction to commit among those changing the same row. The later one is rolled back.",
      },
      {
        term: "Consistent read",
        gloss:
          "How InnoDB shows a snapshot to SELECT statements inside a transaction. It doesn't necessarily apply to DML such as UPDATE.",
      },
      {
        term: "Atomic UPDATE",
        gloss:
          "A single UPDATE in which the database applies the operation to the current value instead of the value read.",
      },
      {
        term: "FOR UPDATE",
        gloss:
          "A SELECT clause that locks the rows it reads. Another transaction that tries to lock the same rows waits for the commit.",
        slug: "pessimistic-locking",
      },
      {
        term: "Optimistic locking",
        gloss:
          "Nothing is locked on read; the write checks that the version read is unchanged. If it changed, the write changes 0 rows.",
        slug: "optimistic-locking",
      },
    ],
    chapters: [
      {
        keyword: "Lost update",
        title: "Compute from the value read, then write",
        scene: SCENES.plain,
        body: [
          "Two transactions read the same counter, and the application writes the value read plus 1. Berenson et al. defined P4 **Lost Update** in a 1995 paper: T1 reads x, T2 changes x, then T1 changes x based on its first read and commits.",
          "This scene is a run observed on PostgreSQL 17.12 at READ COMMITTED, its default [isolation level](isolation-levels). Both transactions read 0, and T2's UPDATE waited for T1's row lock, then wrote 1. Both committed, yet the counter is 1, not 2.",
        ],
        note: {
          kind: "limit",
          text: "The same paper showed this is possible at READ COMMITTED. On MySQL 8.4.13 InnoDB at READ COMMITTED the counter was 1 as well. So would a higher isolation level stop it?",
        },
      },
      {
        keyword: "First-committer-wins",
        title: "PostgreSQL REPEATABLE READ rolls the later write back",
        scene: SCENES.pgRepeatable,
        body: [
          "The same paper showed that [snapshot isolation](snapshot-isolation)'s **first-committer-wins** rule prevents it. This scene is the same order observed on PostgreSQL 17.12 at REPEATABLE READ.",
          "T2's UPDATE waited for T1's commit, then failed with SQLSTATE 40001, could not serialize access due to concurrent update. value = value + 1, FOR UPDATE and the version check got the same error at this level and at SERIALIZABLE.",
        ],
        note: {
          kind: "cost",
          text: "The application has to run the rolled-back transaction again from the start. So does MySQL InnoDB, whose level has the same name, stop it too?",
        },
      },
      {
        keyword: "Consistent read",
        title: "InnoDB REPEATABLE READ doesn't notice",
        scene: SCENES.innodbRepeatable,
        body: [
          "MySQL InnoDB's default level is REPEATABLE READ. This scene is a run observed on MySQL 8.4.13 at REPEATABLE READ. T2's UPDATE waited for T1's commit, then wrote 1; both committed and the counter is 1.",
          "According to the MySQL docs, InnoDB's **consistent read** snapshot applies to SELECT statements inside a transaction, not necessarily to DML. An UPDATE can change a row another transaction has just committed, so it doesn't check whether the row changed since it was read.",
        ],
        note: {
          kind: "limit",
          text: "The same level name means different things in different databases. In the Hermitage table, InnoDB prevents lost updates only at SERIALIZABLE. So what if the application didn't use the value it read at all?",
        },
      },
      {
        keyword: "Atomic UPDATE",
        title: "Let the database add to the current value",
        scene: SCENES.atomic,
        body: [
          "The write ignores the value read and uses an **atomic UPDATE**: UPDATE counters SET value = value + 1. This scene is a run observed on PostgreSQL 17.12 at READ COMMITTED; the SELECT before it stays, but its value is not used.",
          "T2's UPDATE waited for T1's commit, then added 1 to 1, and the counter became 2. At READ COMMITTED, PostgreSQL's second UPDATE waits for the first updater to commit and applies its operation to the updated row version. MySQL 8.4.13 InnoDB at READ COMMITTED and REPEATABLE READ also ended at 2.",
          "A condition such as stock never going below 0 goes into the statement, as in WHERE stock >= 1, and the changed row count tells whether it succeeded.",
        ],
        note: {
          kind: "limit",
          text: "It works only when the new value can be written as an SQL expression. So how is a value the application has to compute protected?",
        },
      },
      {
        keyword: "FOR UPDATE",
        title: "Lock on read",
        scene: SCENES.forUpdate,
        body: [
          "When the application has to compute the value, read with SELECT ... **FOR UPDATE**. This scene is a run observed on PostgreSQL 17.12 at READ COMMITTED. T2's FOR UPDATE waited for T1's commit, then read 1 and wrote 2. MySQL 8.4.13 InnoDB behaved the same at all three levels.",
          "The MySQL docs also say to read a counter with FOR UPDATE before incrementing it.",
        ],
        note: {
          kind: "cost",
          text: "The lock is held until commit, so the transaction must not make external calls. To limit the wait, use __lock_timeout__ (55P03) in PostgreSQL and __innodb_lock_wait_timeout__ (default 50 s) in InnoDB. So what if nothing were locked on read, and the write only checked whether the row changed in between?",
        },
      },
      {
        keyword: "Optimistic locking",
        title: "Write only if the version is unchanged",
        scene: SCENES.version,
        body: [
          "Read a version column along with the value, and write only if that version is unchanged (UPDATE ... WHERE id = 1 AND version = 0). Nothing is locked on read. This is **optimistic locking**.",
          "This scene is a run observed on PostgreSQL 17.12 at READ COMMITTED. T2's UPDATE waited for T1's commit, then changed 0 rows, and the counter holds T1's 1. MySQL 8.4.13 InnoDB at READ COMMITTED and REPEATABLE READ also changed 0 rows.",
          "The read and the write may be in different requests. Ruby on Rails' Active Record bumps a __lock_version__ column on every save when the table has one, and raises ActiveRecord::StaleObjectError if someone else saved in between.",
        ],
        note: {
          kind: "cost",
          text: "No error is raised, so always check the changed row count; when it is 0, reread and retry or tell the user.",
        },
      },
    ],
  },
};
