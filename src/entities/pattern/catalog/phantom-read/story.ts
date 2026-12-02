import type { RunKey } from "@/entities/pattern/catalog/phantom-read/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/phantom-read.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 research/verify/phantom-read/results.tsv에 기록한 실제 실행을 재생합니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation loops. */
  readonly scene: RunKey;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  readTwice: { db: "postgresql", isolation: "READ COMMITTED", mode: "plain" },
  pgSnapshot: { db: "postgresql", isolation: "REPEATABLE READ", mode: "update" },
  innodbUpdate: { db: "mysql", isolation: "REPEATABLE READ", mode: "update" },
  nextKey: { db: "mysql", isolation: "REPEATABLE READ", mode: "for-update" },
  pgForUpdate: { db: "postgresql", isolation: "READ COMMITTED", mode: "for-update" },
} as const satisfies Record<string, RunKey>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "팬텀",
        gloss:
          "같은 조건으로 다시 읽었을 때, 그 사이 다른 트랜잭션이 커밋한 행 때문에 조건에 맞는 행의 집합이 달라지는 현상입니다.",
      },
      {
        term: "스냅샷 격리",
        gloss: "트랜잭션이 시작 시점의 스냅샷을 읽어, 다시 읽어도 처음 본 집합을 보는 방식입니다.",
        slug: "snapshot-isolation",
      },
      {
        term: "일관 읽기",
        gloss:
          "InnoDB의 일반 SELECT가 잠그지 않고 스냅샷을 읽는 방식입니다. REPEATABLE READ에서는 첫 읽기 때 만든 스냅샷을 이어서 읽습니다.",
      },
      {
        term: "갭 잠금",
        gloss:
          "InnoDB가 인덱스 레코드 사이 빈 구간을 잠가 다른 트랜잭션이 그 구간에 행을 넣지 못하게 하는 잠금입니다.",
        slug: "gap-lock",
      },
      {
        term: "next-key 잠금",
        gloss:
          "InnoDB REPEATABLE READ의 범위 조건 잠금 읽기, UPDATE, DELETE가 훑은 인덱스 범위에 거는 잠금입니다. 그 범위로의 삽입을 막습니다.",
      },
      {
        term: "쓰기 스큐",
        gloss:
          "조건에 맞는 행이 없음을 확인하고 각자 새 행을 넣는 트랜잭션들이, 잠글 행이 없어 서로를 막지 못하는 이상 현상입니다.",
        slug: "write-skew",
      },
    ],
    chapters: [
      {
        keyword: "팬텀",
        title: "같은 조건으로 두 번 읽기",
        scene: SCENES.readTwice,
        body: [
          "Berenson 등은 1995년 논문에서 ANSI SQL의 현상 P3 **팬텀**(Phantom)을 이렇게 정리했습니다. T1이 조건에 맞는 행들을 읽고, T2가 그 조건에 맞는 행을 만들어 커밋한 뒤, T1이 같은 조건으로 다시 읽으면 다른 집합을 얻습니다.",
          "이 장면은 PostgreSQL 17.12의 기본 [격리 수준](isolation-levels)인 READ COMMITTED에서 관찰한 실행입니다. T1은 12월 1일 주문을 조회해 1, 2를 얻었습니다. T2가 같은 날 주문 4를 넣고 커밋한 뒤 같은 조회는 1, 2, 4를 돌려줬습니다.",
        ],
        note: {
          kind: "limit",
          text: "READ COMMITTED는 두 DB 모두 팬텀을 허용합니다. MySQL 8.4.13 InnoDB의 READ COMMITTED에서도 결과가 같았습니다. 그렇다면 트랜잭션이 다시 읽어도 처음 본 집합을 보게 하면 어떨까요?",
        },
      },
      {
        keyword: "스냅샷 격리",
        title: "스냅샷으로 새 행 가리기",
        scene: SCENES.pgSnapshot,
        body: [
          "표준은 REPEATABLE READ까지 팬텀을 허용하고 SERIALIZABLE에서만 금지합니다. Berenson 등은 같은 논문에서 **스냅샷 격리**는 다시 읽어도 옛 집합이 보여 이런 팬텀이 없다고 보였습니다. PostgreSQL 문서는 REPEATABLE READ의 팬텀을 Allowed, but not in PG로 표시합니다.",
          "이 장면은 PostgreSQL 17.12 REPEATABLE READ에서 T1이 같은 조건으로 정산 완료를 표시하는 실행입니다. UPDATE는 오류 없이 2행만 바꿨고, 다시 읽어도 1, 2였습니다. 이 수준과 SERIALIZABLE에서 일반 SELECT, FOR UPDATE, UPDATE 모두 주문 4를 보지 않았습니다.",
        ],
        note: {
          kind: "cost",
          text: "주문 4는 커밋됐지만 이 트랜잭션은 처리하지 않았으므로, 다음 배치가 처리해야 합니다. 그렇다면 같은 REPEATABLE READ인 MySQL InnoDB에서도 UPDATE가 새 행을 건드리지 않을까요?",
        },
      },
      {
        keyword: "일관 읽기",
        title: "안 보이던 행까지 고치는 InnoDB의 UPDATE",
        scene: SCENES.innodbUpdate,
        body: [
          "MySQL InnoDB REPEATABLE READ에서 일반 SELECT는 **일관 읽기**로, 첫 읽기 때 만든 스냅샷을 함께 씁니다. 잠금 읽기와 UPDATE, DELETE는 최신 커밋된 행을 봅니다.",
          "이 장면은 같은 순서를 MySQL 8.4.13 REPEATABLE READ에서 관찰한 실행입니다. 일반 SELECT는 1, 2를 봤는데 같은 조건의 UPDATE가 3행을 바꿨고, 이후 일반 SELECT에 주문 4가 나타났습니다. 트랜잭션이 직접 고친 행은 그 트랜잭션에 보이기 때문입니다.",
          "합산한 행만 고치려면 조건을 되풀이하지 말고 읽은 id로 UPDATE합니다.",
        ],
        note: {
          kind: "limit",
          text: "이 실행에서 T2의 INSERT는 기다리지 않았습니다. 일반 SELECT는 범위에 새 행이 들어오는 것을 막지 않습니다. 그렇다면 읽은 범위를 잠가 새 행이 들어오지 못하게 하면 어떨까요?",
        },
      },
      {
        keyword: "next-key 잠금",
        title: "next-key 잠금으로 범위 삽입 막기",
        scene: SCENES.nextKey,
        body: [
          "InnoDB REPEATABLE READ의 범위 조건 잠금 읽기, UPDATE, DELETE는 훑은 인덱스 범위에 **갭 잠금**이나 **next-key 잠금**을 겁니다. 이 장면은 MySQL 8.4.13 REPEATABLE READ에서 T1의 첫 조회가 FOR UPDATE인 실행입니다. T2의 INSERT가 T1의 커밋까지 기다렸고, T1은 끝까지 1, 2를 읽었습니다.",
          "잠금은 훑은 범위에만 걸려, 범위 밖 날짜의 INSERT는 기다리지 않았습니다. SERIALIZABLE은 autocommit이 꺼져 있으면 일반 SELECT를 FOR SHARE로 바꾸므로 네 방식 모두 기다렸습니다. READ COMMITTED는 갭 잠금을 대부분 쓰지 않아, FOR UPDATE여도 INSERT가 기다리지 않았습니다.",
        ],
        note: {
          kind: "cost",
          text: "다른 세션의 INSERT가 커밋까지 기다립니다. 기다리는 INSERT는 __innodb_lock_wait_timeout__(기본 50초) 뒤 ERROR 1205로 그 문장만 되돌려집니다. 그렇다면 PostgreSQL의 FOR UPDATE도 이렇게 범위를 잠글까요?",
        },
      },
      {
        keyword: "쓰기 스큐",
        title: "범위를 지키지 않는 PostgreSQL의 FOR UPDATE",
        scene: SCENES.pgForUpdate,
        body: [
          "이 장면은 PostgreSQL 17.12 READ COMMITTED에서 T1의 조회가 모두 FOR UPDATE인 실행입니다. T2의 INSERT는 기다리지 않았고, 다시 읽은 결과는 1, 2, 4였습니다. 실행 결과 어느 수준에서도 T2의 INSERT가 기다리지 않았습니다.",
          "조건에 맞는 행이 없음을 확인하고 새 행을 넣으면, 잠글 행이 없어 **쓰기 스큐**로 이어집니다. 없는 행을 근거로 판단한다면 SERIALIZABLE과 재시도, 또는 제약 조건을 씁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Phantom",
        gloss:
          "Reading the same condition again and getting a different set of matching rows, because another transaction committed a row in between.",
      },
      {
        term: "Snapshot isolation",
        gloss:
          "A transaction reads a snapshot as of its start, so a reread still sees the set it saw first.",
        slug: "snapshot-isolation",
      },
      {
        term: "Consistent read",
        gloss:
          "How a plain InnoDB SELECT reads a snapshot without locking. At REPEATABLE READ it keeps reading the snapshot taken at the first read.",
      },
      {
        term: "Gap lock",
        gloss:
          "An InnoDB lock on the gap between index records that keeps other transactions from inserting rows into it.",
        slug: "gap-lock",
      },
      {
        term: "Next-key lock",
        gloss:
          "The lock InnoDB REPEATABLE READ puts on the index range a locking read, UPDATE or DELETE with a range condition scans. It blocks inserts into that range.",
      },
      {
        term: "Write skew",
        gloss:
          "Transactions that each check that no row matches and then insert one can't block each other, because there is no row to lock.",
        slug: "write-skew",
      },
    ],
    chapters: [
      {
        keyword: "Phantom",
        title: "Read the same condition twice",
        scene: SCENES.readTwice,
        body: [
          "Berenson et al. described ANSI SQL's phenomenon P3 **Phantom** in a 1995 paper: T1 reads the rows matching a condition, T2 creates a row matching it and commits, and T1 gets a different set when it reads the same condition again.",
          "This scene is a run observed on PostgreSQL 17.12 at READ COMMITTED, its default [isolation level](isolation-levels). T1 queried the orders of December 1 and got 1, 2. After T2 inserted order 4 on that day and committed, the same query returned 1, 2, 4.",
        ],
        note: {
          kind: "limit",
          text: "READ COMMITTED allows phantoms in both databases. MySQL 8.4.13 InnoDB at READ COMMITTED gave the same result. So what if a reread kept showing the set the transaction saw first?",
        },
      },
      {
        keyword: "Snapshot isolation",
        title: "A snapshot hides the new row",
        scene: SCENES.pgSnapshot,
        body: [
          "The standard allows phantoms up to REPEATABLE READ and forbids them only at SERIALIZABLE. The same paper by Berenson et al. showed that **snapshot isolation** has no such phantoms, because a reread still sees the old set. The PostgreSQL docs mark phantoms at REPEATABLE READ as Allowed, but not in PG.",
          "This scene is a run observed on PostgreSQL 17.12 at REPEATABLE READ, where T1 marks the same condition as settled. The UPDATE changed only 2 rows without an error, and reading again still gave 1, 2. At this level and at SERIALIZABLE, plain SELECT, FOR UPDATE and UPDATE never saw order 4.",
        ],
        note: {
          kind: "cost",
          text: "Order 4 is committed, but this transaction didn't handle it, so the next batch has to. So does an UPDATE leave the new row alone at REPEATABLE READ in MySQL InnoDB too?",
        },
      },
      {
        keyword: "Consistent read",
        title: "In InnoDB an UPDATE changes rows the SELECT didn't see",
        scene: SCENES.innodbUpdate,
        body: [
          "At MySQL InnoDB REPEATABLE READ, a plain SELECT is a **consistent read** that shares the snapshot taken at the first read. Locking reads, UPDATE and DELETE see the latest committed rows.",
          "This scene is the same order observed on MySQL 8.4.13 at REPEATABLE READ. The plain SELECT saw 1, 2, yet an UPDATE with the same condition changed 3 rows, and order 4 then showed up in the next plain SELECT. Rows a transaction changed itself are visible to it.",
          "To change only the rows you summed, update by the ids you read instead of repeating the condition.",
        ],
        note: {
          kind: "limit",
          text: "In this run T2's INSERT didn't wait. A plain SELECT doesn't keep new rows out of the range. So what if the range that was read were locked, so no new row could get in?",
        },
      },
      {
        keyword: "Next-key lock",
        title: "Next-key locks block inserts into the range",
        scene: SCENES.nextKey,
        body: [
          "At InnoDB REPEATABLE READ, locking reads, UPDATE and DELETE with a range condition put a **gap lock** or a **next-key lock** on the index range they scan. This scene is a run observed on MySQL 8.4.13 at REPEATABLE READ where T1's first query uses FOR UPDATE. T2's INSERT waited until T1 committed, and T1 read 1, 2 to the end.",
          "The locks cover only the scanned range, so an INSERT for a date outside it didn't wait. SERIALIZABLE turns plain SELECT into FOR SHARE when autocommit is off, so all four ways waited there. READ COMMITTED mostly doesn't use gap locks, and the INSERT didn't wait even with FOR UPDATE.",
        ],
        note: {
          kind: "cost",
          text: "Other sessions' INSERTs wait until commit. A waiting INSERT fails with ERROR 1205 after __innodb_lock_wait_timeout__ (default 50 s), and only that statement is rolled back. So does FOR UPDATE lock the range in PostgreSQL too?",
        },
      },
      {
        keyword: "Write skew",
        title: "PostgreSQL's FOR UPDATE doesn't guard the range",
        scene: SCENES.pgForUpdate,
        body: [
          "This scene is a run observed on PostgreSQL 17.12 at READ COMMITTED where all of T1's queries use FOR UPDATE. T2's INSERT didn't wait, and reading again returned 1, 2, 4. In the recorded runs T2's INSERT didn't wait at any level.",
          "Checking that no row matches and then inserting one leaves no row to lock, which leads to **write skew**. When a decision rests on rows that don't exist, use SERIALIZABLE with retries, or a constraint.",
        ],
      },
    ],
  },
};
