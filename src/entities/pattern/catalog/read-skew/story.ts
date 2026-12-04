import type { SimulationParams } from "@/entities/pattern/catalog/read-skew/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/read-skew.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 모두 research/verify/read-skew에서 실제 서버로 기록한 실행입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const SCENES = {
  readCommitted: {
    db: "postgresql",
    transactionIsolation: "READ COMMITTED",
    scenario: "two-reads",
  },
  snapshot: {
    db: "postgresql",
    transactionIsolation: "REPEATABLE READ",
    scenario: "two-reads",
  },
  lockingRead: {
    db: "mysql",
    transactionIsolation: "REPEATABLE READ",
    scenario: "locking-read",
  },
  lockFirst: {
    db: "postgresql",
    transactionIsolation: "READ COMMITTED",
    scenario: "lock-first",
  },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "읽기 스큐",
        gloss:
          "한 트랜잭션이 연관된 두 값을 나눠 읽는 사이 다른 트랜잭션이 둘을 함께 고쳐, 어느 커밋 상태와도 맞지 않는 조합을 보는 일입니다.",
      },
      {
        term: "스냅샷 격리",
        gloss:
          "트랜잭션마다 한 스냅샷을 읽는 격리 수준입니다. PostgreSQL REPEATABLE READ가 이 방식입니다.",
        slug: "snapshot-isolation",
      },
      {
        term: "잠금 읽기",
        gloss:
          "SELECT ... FOR SHARE나 FOR UPDATE처럼 읽은 행을 잠그는 읽기입니다. InnoDB에서는 스냅샷이 아니라 최신 커밋 행을 읽습니다.",
        slug: "pessimistic-locking",
      },
      {
        term: "FOR SHARE",
        gloss:
          "읽은 행에 공유 잠금을 거는 절입니다. 그 행을 고치려는 다른 트랜잭션은 커밋까지 기다립니다.",
      },
    ],
    chapters: [
      {
        keyword: "읽기 스큐",
        title: "두 계좌를 한 행씩 나눠 읽기",
        scene: SCENES.readCommitted,
        body: [
          "계좌 x와 y는 50씩이고, 둘 사이의 이체는 합계 100을 바꾸지 않습니다. T1은 x를 읽고 나서 y를 읽어 합계를 냅니다.",
          "T1이 x에서 50을 읽은 뒤 T2가 x에서 y로 10을 옮기고 커밋합니다. T1이 이어서 y를 읽자 60이 나와 합계가 110이 됩니다. 커밋된 상태는 50과 50, 40과 60뿐인데 T1은 둘을 섞어 봤습니다. 이것이 **읽기 스큐**입니다.",
          "이 장면은 PostgreSQL 17.12의 기본 [격리 수준](isolation-levels)인 READ COMMITTED에서 관찰한 실행입니다. MySQL 8.4.13 READ COMMITTED에서도 같았습니다.",
        ],
        note: {
          kind: "limit",
          text: "READ COMMITTED는 문장마다 새 스냅샷을 읽으므로, 두 SELECT 사이에 커밋된 이체가 뒤 SELECT에만 보입니다. 그렇다면 트랜잭션의 모든 읽기가 한 시점의 데이터를 보게 하면 어떨까요?",
        },
      },
      {
        keyword: "스냅샷 격리",
        title: "트랜잭션 하나를 스냅샷 하나로 읽기",
        scene: SCENES.snapshot,
        body: [
          "**스냅샷 격리**에서는 트랜잭션이 한 시점의 스냅샷만 읽습니다. PostgreSQL REPEATABLE READ는 트랜잭션의 첫 쿼리 시점에, InnoDB REPEATABLE READ는 첫 일반 읽기 시점에 스냅샷을 잡습니다.",
          "이 장면은 같은 순서를 PostgreSQL 17.12 REPEATABLE READ에서 관찰한 실행입니다. T2가 커밋한 뒤에도 T1은 y에서 50을 읽어 합계 100을 봤습니다. 두 DB의 REPEATABLE READ와 SERIALIZABLE 모두 같았습니다.",
        ],
        note: {
          kind: "limit",
          text: "InnoDB에서 FOR SHARE나 FOR UPDATE는 스냅샷이 아니라 최신 커밋 행을 읽습니다. 그렇다면 한 트랜잭션에서 스냅샷 읽기와 잠금 읽기를 섞으면 어떻게 될까요?",
        },
      },
      {
        keyword: "잠금 읽기",
        title: "스냅샷 밖의 최신 행을 읽는 잠금 읽기",
        scene: SCENES.lockingRead,
        body: [
          "이 장면은 MySQL 8.4.13 REPEATABLE READ에서 T1이 y만 FOR SHARE로 읽은 실행입니다. 일반 SELECT로 x에서 50을, **잠금 읽기**로 y에서 60을 읽어 합계가 다시 110이 됐습니다.",
          "Hermitage 표도 InnoDB REPEATABLE READ가 읽기 스큐를 읽기만 하는 트랜잭션에서만 막는다고 표시합니다. 같은 순서에서 PostgreSQL 17.12 REPEATABLE READ와 SERIALIZABLE은 T1의 FOR SHARE를 40001 could not serialize access due to concurrent update로 실패시켰습니다.",
        ],
        note: {
          kind: "limit",
          text: "InnoDB는 어긋난 값을 그대로 돌려주고, PostgreSQL은 T1을 되돌려 재시도가 필요합니다. 그렇다면 읽을 두 행을 먼저 잠가 두면 어떨까요?",
        },
      },
      {
        keyword: "FOR SHARE",
        title: "두 행을 먼저 공유 잠금으로 읽기",
        scene: SCENES.lockFirst,
        body: [
          "T1이 x와 y를 모두 **FOR SHARE**로 읽어 공유 잠금을 겁니다. T2의 UPDATE는 T1이 커밋할 때까지 기다렸고, T1은 50과 50을 읽어 합계 100을 봤습니다.",
          "이 장면은 PostgreSQL 17.12 READ COMMITTED의 실행입니다. 두 DB의 세 수준 모두 T2가 T1의 커밋까지 기다렸습니다.",
        ],
        note: {
          kind: "cost",
          text: "T1이 끝날 때까지 두 행을 고치는 쓰기가 멈춥니다. InnoDB의 일반 스냅샷 읽기는 잠금을 잡지 않아 이런 대기가 없습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Read skew",
        gloss:
          "A transaction reads two related values separately while another transaction changes both in between, so it sees a combination no committed state ever had.",
      },
      {
        term: "Snapshot isolation",
        gloss:
          "An isolation level where each transaction reads one snapshot. PostgreSQL REPEATABLE READ works this way.",
        slug: "snapshot-isolation",
      },
      {
        term: "Locking read",
        gloss:
          "A read that locks the rows it returns, like SELECT ... FOR SHARE or FOR UPDATE. In InnoDB it reads the latest committed rows, not the snapshot.",
        slug: "pessimistic-locking",
      },
      {
        term: "FOR SHARE",
        gloss:
          "A clause that puts a shared lock on the rows read. Another transaction that tries to change those rows waits for the commit.",
      },
    ],
    chapters: [
      {
        keyword: "Read skew",
        title: "Read two accounts one row at a time",
        scene: SCENES.readCommitted,
        body: [
          "Accounts x and y hold 50 each, and a transfer between them never changes the total of 100. T1 reads x, then y, and adds them up.",
          "After T1 reads 50 from x, T2 moves 10 from x to y and commits. T1 then reads y and gets 60, so its sum is 110. The only committed states were 50 and 50, then 40 and 60, but T1 saw a mix of both. This is **read skew**.",
          "This scene was observed at READ COMMITTED, the PostgreSQL 17.12 default [isolation level](isolation-levels). MySQL 8.4.13 at READ COMMITTED did the same.",
        ],
        note: {
          kind: "limit",
          text: "READ COMMITTED reads a fresh snapshot for every statement, so a transfer committed between the two SELECTs shows up only in the second. So what if every read in the transaction saw the data as of one moment?",
        },
      },
      {
        keyword: "Snapshot isolation",
        title: "Read the whole transaction from one snapshot",
        scene: SCENES.snapshot,
        body: [
          "Under **snapshot isolation** a transaction reads only one snapshot. PostgreSQL REPEATABLE READ takes it at the transaction's first query, InnoDB REPEATABLE READ at its first plain read.",
          "This scene is the same order observed on PostgreSQL 17.12 REPEATABLE READ. Even after T2 committed, T1 read 50 from y and saw a sum of 100. REPEATABLE READ and SERIALIZABLE on both databases did the same.",
        ],
        note: {
          kind: "limit",
          text: "In InnoDB, FOR SHARE and FOR UPDATE read the latest committed rows, not the snapshot. So what happens when one transaction mixes snapshot reads and locking reads?",
        },
      },
      {
        keyword: "Locking read",
        title: "A locking read sees past the snapshot",
        scene: SCENES.lockingRead,
        body: [
          "This scene was observed on MySQL 8.4.13 REPEATABLE READ with T1 reading only y with FOR SHARE. A plain SELECT read 50 from x, a **locking read** read 60 from y, and the sum was 110 again.",
          "The Hermitage table also marks InnoDB REPEATABLE READ as preventing read skew only in read-only transactions. In the same order, PostgreSQL 17.12 REPEATABLE READ and SERIALIZABLE failed T1's FOR SHARE with 40001 could not serialize access due to concurrent update.",
        ],
        note: {
          kind: "limit",
          text: "InnoDB returns the mismatched value as is, and PostgreSQL rolls T1 back so it has to retry. So what if both rows were locked before reading?",
        },
      },
      {
        keyword: "FOR SHARE",
        title: "Read both rows under a shared lock first",
        scene: SCENES.lockFirst,
        body: [
          "T1 reads x and y with **FOR SHARE**, which puts a shared lock on both. T2's UPDATE waited until T1 committed, and T1 read 50 and 50 for a sum of 100.",
          "This scene is the PostgreSQL 17.12 READ COMMITTED run. At all three levels on both databases, T2 waited for T1's commit.",
        ],
        note: {
          kind: "cost",
          text: "Writes to the two rows stop until T1 ends. A plain InnoDB snapshot read takes no locks, so it has no such wait.",
        },
      },
    ],
  },
};
