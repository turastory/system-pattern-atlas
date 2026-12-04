import type { RunKey } from "@/entities/pattern/catalog/non-repeatable-read/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/non-repeatable-read.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 research/verify/non-repeatable-read/results.tsv에 기록한 실제 실행을 재생합니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation loops. */
  readonly scene: RunKey;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  readTwice: { db: "postgresql", isolation: "READ COMMITTED", mode: "update" },
  sharedLock: { db: "mysql", isolation: "SERIALIZABLE", mode: "update" },
  snapshot: { db: "postgresql", isolation: "REPEATABLE READ", mode: "update" },
  lockingRead: { db: "mysql", isolation: "REPEATABLE READ", mode: "plain-then-for-update" },
  serializationError: {
    db: "postgresql",
    isolation: "REPEATABLE READ",
    mode: "plain-then-for-update",
  },
} as const satisfies Record<string, RunKey>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "반복 불가능한 읽기",
        gloss:
          "한 트랜잭션이 같은 행을 다시 읽었을 때, 그사이 다른 트랜잭션의 커밋으로 값이 바뀌었거나 행이 사라진 현상입니다.",
      },
      {
        term: "공유 잠금",
        gloss:
          "읽은 행에 거는 잠금입니다. 다른 트랜잭션도 읽을 수는 있지만, 잠금이 풀릴 때까지 그 행을 고치지 못합니다.",
      },
      {
        term: "스냅샷 격리",
        gloss: "트랜잭션이 한 시점의 스냅샷을 읽어, 다시 읽어도 처음 본 값을 보는 격리 수준입니다.",
        slug: "snapshot-isolation",
      },
      {
        term: "잠금 읽기",
        gloss:
          "SELECT ... FOR UPDATE나 FOR SHARE처럼 읽으면서 행을 잠그는 읽기입니다. InnoDB에서는 스냅샷이 아니라 최신 데이터를 읽습니다.",
        slug: "pessimistic-locking",
      },
      {
        term: "직렬화 오류",
        gloss:
          "격리 수준을 지킬 수 없을 때 DB가 트랜잭션을 되돌리며 내는 오류입니다. PostgreSQL은 SQLSTATE 40001을 씁니다.",
      },
    ],
    chapters: [
      {
        keyword: "반복 불가능한 읽기",
        title: "같은 행을 두 번 읽기",
        scene: SCENES.readTwice,
        body: [
          "T1이 상품 가격을 읽어 100을 얻고, 같은 트랜잭션에서 다시 읽습니다. 그사이 T2가 가격을 120으로 바꾸고 커밋합니다. Berenson 등은 이것을 P2 **반복 불가능한 읽기**(Non-repeatable or Fuzzy Read)로 정리했습니다. T1이 다시 읽으면 바뀐 값을 받거나 데이터가 사라진 것을 발견합니다.",
          "이 장면은 PostgreSQL 17.12의 기본 [격리 수준](isolation-levels)인 READ COMMITTED에서 관찰한 실행입니다. T1의 두 읽기는 100과 120이었습니다. T2가 행을 지운 실행에서는 두 번째 읽기가 행을 찾지 못했고, MySQL 8.4.13 InnoDB의 READ COMMITTED도 결과가 같았습니다.",
        ],
        note: {
          kind: "limit",
          text: "READ COMMITTED는 [더티 리드](dirty-read)를 막지만, 문서대로 연속한 두 SELECT가 다른 데이터를 볼 수 있습니다. 그렇다면 T1이 읽은 행을 커밋할 때까지 아무도 고치지 못하게 잠그면 어떨까요?",
        },
      },
      {
        keyword: "공유 잠금",
        title: "읽은 행을 커밋까지 잠그기",
        scene: SCENES.sharedLock,
        body: [
          "잠금으로 구현한 REPEATABLE READ는 읽은 행의 **공유 잠금**을 트랜잭션 끝까지 쥡니다. Berenson 등은 P2를 막는 것이 데이터 항목의 긴 읽기 잠금과 같다고 보였고, SQL Server REPEATABLE READ가 이 방식입니다.",
          "InnoDB REPEATABLE READ의 일반 SELECT는 잠그지 않는 일관 읽기입니다. SERIALIZABLE에서는 autocommit이 꺼져 있으면 일반 SELECT를 __SELECT ... FOR SHARE__로 바꿔 공유 잠금을 겁니다. 이 장면에서 T2의 UPDATE는 T1이 커밋할 때까지 기다렸고, T1은 100을 두 번 읽었습니다. FOR SHARE를 직접 붙인 실행에서는 두 DB의 네 수준 모두 같았습니다.",
        ],
        note: {
          kind: "cost",
          text: "쓰기가 읽은 트랜잭션이 끝날 때까지 기다립니다. SQL Server 문서도 이 때문에 READ COMMITTED보다 동시성이 낮다고 적습니다. 그렇다면 쓰기를 막지 않고 처음 본 값을 계속 읽을 수는 없을까요?",
        },
      },
      {
        keyword: "스냅샷 격리",
        title: "첫 스냅샷을 계속 읽기",
        scene: SCENES.snapshot,
        body: [
          "PostgreSQL REPEATABLE READ는 트랜잭션이 시작하기 전에 커밋된 데이터만 보고, 같은 트랜잭션의 연속한 SELECT는 같은 데이터를 봅니다. Berenson 등은 **스냅샷 격리**에서는 A2가 일어날 수 없다고 보였습니다.",
          "이 장면에서 T2의 UPDATE는 기다리지 않고 커밋했고, T1은 100을 두 번 읽었습니다. T2가 행을 지운 실행에서도 T1은 100을 다시 읽었습니다. InnoDB REPEATABLE READ의 일반 SELECT도 첫 읽기가 만든 스냅샷을 읽어 결과가 같았습니다.",
        ],
        note: {
          kind: "limit",
          text: "스냅샷은 일반 SELECT의 이야기입니다. 그렇다면 T1이 그 행을 다시 잠그며 읽으면 어떻게 될까요?",
        },
      },
      {
        keyword: "잠금 읽기",
        title: "잠금 읽기는 최신 값 보기",
        scene: SCENES.lockingRead,
        body: [
          "InnoDB의 SELECT ... FOR UPDATE는 최신 데이터를 읽고 읽은 행에 배타 잠금을 겁니다. 스냅샷을 읽는 일반 SELECT와 다른 값을 볼 수 있는 **잠금 읽기**입니다.",
          "이 장면은 InnoDB의 기본 수준인 REPEATABLE READ의 실행입니다. T1의 일반 SELECT는 100, 같은 트랜잭션의 FOR UPDATE는 120을 돌려줬습니다.",
        ],
        note: {
          kind: "limit",
          text: "기본 수준에서도 일반 SELECT와 잠금 읽기를 섞으면 같은 행을 다른 값으로 읽습니다. MySQL 문서도 읽은 값으로 관련 데이터를 고칠 때 일반 SELECT로는 보호가 부족하다고 적습니다. 그렇다면 PostgreSQL REPEATABLE READ에서 같은 순서로 실행하면 어떻게 될까요?",
        },
      },
      {
        keyword: "직렬화 오류",
        title: "PostgreSQL은 직렬화 오류로 거부하기",
        scene: SCENES.serializationError,
        body: [
          "PostgreSQL REPEATABLE READ에서는 FOR UPDATE, UPDATE, DELETE도 트랜잭션이 시작할 때 커밋된 행만 찾습니다. 그 행을 다른 트랜잭션이 고치고 커밋했으면 could not serialize access due to concurrent update라는 **직렬화 오류**로 트랜잭션을 되돌립니다.",
          "이 장면에서 T1의 FOR UPDATE는 SQLSTATE 40001로 실패했습니다. SERIALIZABLE에서도 결과가 같았습니다.",
        ],
        note: {
          kind: "cost",
          text: "되돌려진 트랜잭션은 처음부터 다시 실행해야 합니다. PostgreSQL 문서도 이 수준을 쓰는 애플리케이션은 직렬화 실패에 대비해 트랜잭션을 재시도해야 한다고 적습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Non-repeatable read",
        gloss:
          "A transaction re-reads a row and finds it modified or deleted by another transaction that committed in between.",
      },
      {
        term: "Shared lock",
        gloss:
          "A lock on the rows a transaction read. Others can still read them but can't modify them until the lock is released.",
      },
      {
        term: "Snapshot isolation",
        gloss:
          "An isolation level where a transaction reads one snapshot, so a re-read sees the value it saw first.",
        slug: "snapshot-isolation",
      },
      {
        term: "Locking read",
        gloss:
          "A read that locks the rows it reads, such as SELECT ... FOR UPDATE or FOR SHARE. In InnoDB it reads the latest data, not the snapshot.",
        slug: "pessimistic-locking",
      },
      {
        term: "Serialization error",
        gloss:
          "The error a database returns when it rolls a transaction back because it can't keep the isolation level. PostgreSQL uses SQLSTATE 40001.",
      },
    ],
    chapters: [
      {
        keyword: "Non-repeatable read",
        title: "Read the same row twice",
        scene: SCENES.readTwice,
        body: [
          "T1 reads a product's price, gets 100, and reads it again in the same transaction. In between, T2 sets the price to 120 and commits. Berenson et al. formalized this as P2, the **non-repeatable read** (or fuzzy read): when T1 re-reads, it gets a modified value or finds the item deleted.",
          "This scene was observed at READ COMMITTED, the default [isolation level](isolation-levels) of PostgreSQL 17.12. T1's two reads returned 100 and 120. In the run where T2 deleted the row, the second read found no row, and MySQL 8.4.13 InnoDB at READ COMMITTED gave the same results.",
        ],
        note: {
          kind: "limit",
          text: "READ COMMITTED prevents [dirty reads](dirty-read), but as its docs say, two successive SELECTs can see different data. So what if the rows T1 read were locked until it commits, so nobody could change them?",
        },
      },
      {
        keyword: "Shared lock",
        title: "Lock what you read until commit",
        scene: SCENES.sharedLock,
        body: [
          "A REPEATABLE READ built on locks holds a **shared lock** on every row it read until the transaction ends. Berenson et al. showed that preventing P2 amounts to long read locks on data items, and SQL Server's REPEATABLE READ works this way.",
          "A plain SELECT at InnoDB REPEATABLE READ is a consistent read without locks. At SERIALIZABLE with autocommit off, InnoDB turns a plain SELECT into __SELECT ... FOR SHARE__, which takes a shared lock. In this scene T2's UPDATE waited until T1 committed, and T1 read 100 twice. In the runs with an explicit FOR SHARE, all four levels in both databases behaved the same.",
        ],
        note: {
          kind: "cost",
          text: "Writers wait until the reading transaction ends. The SQL Server docs say this makes concurrency lower than at READ COMMITTED. So could T1 keep seeing its first value without blocking writers?",
        },
      },
      {
        keyword: "Snapshot isolation",
        title: "Keep reading the first snapshot",
        scene: SCENES.snapshot,
        body: [
          "PostgreSQL REPEATABLE READ only sees data committed before the transaction began, and successive SELECTs in one transaction see the same data. Berenson et al. showed that A2 cannot occur under **snapshot isolation**.",
          "In this scene T2's UPDATE committed without waiting, and T1 read 100 twice. In the run where T2 deleted the row, T1 still read 100 again. Plain SELECTs at InnoDB REPEATABLE READ read the snapshot of the first read and gave the same results.",
        ],
        note: {
          kind: "limit",
          text: "The snapshot is about plain SELECTs. So what happens when T1 reads the row again with a lock?",
        },
      },
      {
        keyword: "Locking read",
        title: "A locking read sees the latest value",
        scene: SCENES.lockingRead,
        body: [
          "In InnoDB, SELECT ... FOR UPDATE reads the latest available data and puts an exclusive lock on the rows it reads. As a **locking read** it can see a different value from a plain SELECT, which reads the snapshot.",
          "This scene is a run at REPEATABLE READ, the InnoDB default. T1's plain SELECT returned 100 and its FOR UPDATE in the same transaction returned 120.",
        ],
        note: {
          kind: "limit",
          text: "Even at the default level, mixing plain SELECT and locking reads reads one row as two values. The MySQL manual also says a regular SELECT does not give enough protection when you change related data based on it. So what does PostgreSQL REPEATABLE READ do with the same sequence?",
        },
      },
      {
        keyword: "Serialization error",
        title: "PostgreSQL rejects it with a serialization error",
        scene: SCENES.serializationError,
        body: [
          "At PostgreSQL REPEATABLE READ, FOR UPDATE, UPDATE and DELETE also find only rows committed as of the transaction start. If another transaction changed such a row and committed, the transaction is rolled back with the **serialization error** could not serialize access due to concurrent update.",
          "In this scene T1's FOR UPDATE failed with SQLSTATE 40001. SERIALIZABLE gave the same result.",
        ],
        note: {
          kind: "cost",
          text: "The rolled-back transaction has to run again from the start. The PostgreSQL docs say applications using this level must be prepared to retry transactions due to serialization failures.",
        },
      },
    ],
  },
};
