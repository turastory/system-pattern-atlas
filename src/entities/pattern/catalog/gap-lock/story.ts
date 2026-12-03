import type { Params } from "@/entities/pattern/catalog/gap-lock/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/gap-lock.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 모두 research/verify/gap-lock에서 실제 서버로 기록한 실행입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
  readonly scene: Params;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  missingKey: { db: "mysql", transaction_isolation: "REPEATABLE-READ", scenario: "missing-key" },
  indexEqual: { db: "mysql", transaction_isolation: "REPEATABLE-READ", scenario: "index-equal" },
  noIndex: { db: "mysql", transaction_isolation: "REPEATABLE-READ", scenario: "no-index" },
  deadlock: {
    db: "mysql",
    transaction_isolation: "REPEATABLE-READ",
    scenario: "check-then-insert",
  },
  readCommitted: {
    db: "mysql",
    transaction_isolation: "READ-COMMITTED",
    scenario: "check-then-insert",
  },
  postgres: { db: "postgresql", transaction_isolation: "READ-COMMITTED", scenario: "missing-key" },
} as const satisfies Record<string, Params>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "갭 잠금",
        gloss:
          "인덱스 레코드 사이의 빈 구간에 거는 잠금입니다. 다른 트랜잭션이 그 구간에 행을 넣지 못하게 하는 것이 유일한 목적입니다.",
      },
      {
        term: "삽입 의도 잠금",
        gloss:
          "INSERT가 행을 넣기 전에 거는 갭 잠금입니다. 다른 트랜잭션의 갭 잠금이나 next-key 잠금과 충돌해 기다립니다.",
      },
      {
        term: "next-key 잠금",
        gloss: "인덱스 레코드의 레코드 잠금과 그 앞 갭의 갭 잠금을 합친 잠금입니다.",
      },
      {
        term: "교착 상태",
        gloss:
          "두 트랜잭션이 서로가 쥔 잠금을 기다려 어느 쪽도 진행하지 못하는 상태입니다. InnoDB는 한쪽을 ERROR 1213으로 되돌립니다.",
        slug: "deadlock",
      },
      {
        term: "READ COMMITTED",
        gloss:
          "InnoDB가 검색과 인덱스 스캔에 갭 잠금을 쓰지 않는 격리 수준입니다. 외래 키 검사와 중복 키 검사에만 갭 잠금이 남습니다.",
        slug: "isolation-levels",
      },
      {
        term: "술어 잠금",
        gloss:
          "PostgreSQL SERIALIZABLE이 pg_locks에 SIReadLock으로 남기는 잠금입니다. 아무것도 막지 않아 교착에 관여하지 않습니다.",
      },
    ],
    chapters: [
      {
        keyword: "갭 잠금",
        title: "없는 키가 들어갈 갭 잠그기",
        scene: SCENES.missingKey,
        body: [
          "갭은 인덱스 레코드 사이의 빈 구간이고, **갭 잠금**은 그 구간에 다른 트랜잭션이 행을 넣지 못하게 합니다. SELECT ... FOR UPDATE가 0행을 돌려줘도 InnoDB REPEATABLE READ는 그 키가 들어갈 갭을 잠급니다.",
          "이 장면은 MySQL 8.4.13 REPEATABLE READ에서 기록한 실행입니다. bookings의 __idx_room__에는 room 10, 20, 30이 있습니다. T1의 room = 25 잠금은 X,GAP 잠금을 (20, 30) 갭에 걸었고, T2의 room 25 INSERT는 **삽입 의도 잠금**(X,GAP,INSERT_INTENTION)으로 T1의 커밋까지 기다렸습니다. 다른 갭인 room 15와 35는 기다리지 않았습니다.",
        ],
        note: {
          kind: "limit",
          text: "찾는 행이 없으면 갭 하나만 잠갔습니다. 그런데 고유하지 않은 인덱스나 범위 조건으로 찾으면 InnoDB는 훑은 인덱스 범위 전체를 잠급니다. 그 범위는 어떤 잠금으로 잠길까요?",
        },
      },
      {
        keyword: "next-key 잠금",
        title: "훑은 범위를 next-key 잠금으로 잠그기",
        scene: SCENES.indexEqual,
        body: [
          "**next-key 잠금**은 인덱스 레코드 잠금과 그 앞 갭 잠금을 합친 것입니다. InnoDB는 REPEATABLE READ에서 검색과 인덱스 스캔에 next-key 잠금을 써서 [팬텀 행](phantom-read)을 막습니다.",
          "이 장면은 T1이 고유하지 않은 idx_room으로 room = 20을 잠근 실행입니다. 레코드 20과 앞 갭에 X, 뒤 갭에 X,GAP이 걸렸고, T2의 room 15와 T3의 room 25 INSERT가 모두 기다렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "잠금은 훑은 범위를 따라갑니다. 그렇다면 조건에 맞는 인덱스가 없어 표 전체를 훑으면 어떻게 될까요?",
        },
      },
      {
        keyword: "next-key 잠금",
        title: "인덱스 없는 조건으로 표 전체 잠그기",
        scene: SCENES.noIndex,
        body: [
          "문서상 표 전체를 훑으면 모든 행이 잠겨 다른 사용자의 INSERT가 모두 막힙니다. 이 장면은 T1이 인덱스 없는 guest = 'b'로 잠근 MySQL 8.4.13 REPEATABLE READ 실행입니다. PRIMARY의 모든 레코드와 __supremum__에 X가 걸렸고, 모든 INSERT가 기다렸습니다.",
          "READ COMMITTED에서는 WHERE 평가 뒤 맞지 않는 행의 잠금이 풀려 id 2의 X,REC_NOT_GAP만 남았습니다.",
        ],
        note: {
          kind: "cost",
          text: "잠그는 쿼리의 조건에 맞는 인덱스가 없으면, 찾는 행과 상관없는 INSERT까지 모두 기다립니다. 그렇다면 두 트랜잭션이 같은 갭을 함께 잠그면 어떻게 될까요?",
        },
      },
      {
        keyword: "교착 상태",
        title: "갭 잠금끼리 막지 않아 생기는 교착",
        scene: SCENES.deadlock,
        body: [
          "문서상 공유와 배타 갭 잠금은 차이가 없고 서로 막지 않습니다. 이 장면은 두 트랜잭션이 room 25를 FOR UPDATE로 확인한 뒤 둘 다 room 25를 넣는 MySQL 8.4.13 REPEATABLE READ 실행입니다.",
          "두 FOR UPDATE가 같은 갭에 X,GAP을 함께 잡았습니다. 이어서 T1의 INSERT가 T2의 갭을 기다리는 동안 T2가 INSERT하자 **교착 상태**가 되어, T2가 ERROR 1213 (40001)로 되돌려졌습니다.",
        ],
        note: {
          kind: "limit",
          text: "확인한 두 트랜잭션이 같은 갭을 쥔 채 서로의 INSERT를 막습니다. 그렇다면 갭 잠금을 쓰지 않는 READ COMMITTED로 내리면 어떨까요?",
        },
      },
      {
        keyword: "READ COMMITTED",
        title: "READ COMMITTED로 갭 잠금을 끄면 생기는 중복",
        scene: SCENES.readCommitted,
        body: [
          "**READ COMMITTED**는 검색과 인덱스 스캔에 갭 잠금을 쓰지 않고, 외래 키 검사와 중복 키 검사에만 남깁니다. 이 장면은 4장과 같은 확인 후 INSERT를 MySQL 8.4.13 READ COMMITTED에서 기록한 실행입니다. 잠금이 하나도 걸리지 않았고, room 25가 두 번 들어갔습니다. PostgreSQL도 같았습니다.",
        ],
        note: {
          kind: "cost",
          text: "중복을 막아야 하면 고유 키에 맡깁니다. 고유 키로 넣으면 실행 결과 두 번째 INSERT가 S,REC_NOT_GAP 잠금으로 기다린 뒤 1062로 실패했고 교착은 없었습니다. 그렇다면 PostgreSQL에서는 1장과 같은 순서가 어떻게 끝날까요?",
        },
      },
      {
        keyword: "술어 잠금",
        title: "갭 잠금이 없는 PostgreSQL",
        scene: SCENES.postgres,
        body: [
          "PostgreSQL의 FOR UPDATE는 돌려준 행만 잠급니다. 이 장면은 1장과 같은 순서를 PostgreSQL 17.12 READ COMMITTED에서 기록한 실행입니다. room = 25 FOR UPDATE 뒤의 room 25 INSERT가 기다리지 않았고, REPEATABLE READ에서도 같았습니다.",
          "SERIALIZABLE의 **술어 잠금**(SIReadLock)은 아무것도 막지 않습니다. 동시에 실행된 트랜잭션들이 무엇을 읽었는지 기록해 두었다가, 그 조합이 직렬 실행 순서와 맞지 않을 때 한 트랜잭션을 serialization failure로 실패시킵니다. 기다리게 하는 대신 실패시키므로 교착에 관여하지 않고, 애플리케이션은 실패한 트랜잭션을 다시 시도해야 합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Gap lock",
        gloss:
          "A lock on the space between index records. Its only purpose is to keep other transactions from inserting into that space.",
      },
      {
        term: "Insert intention lock",
        gloss:
          "The gap lock an INSERT sets before adding a row. It conflicts with, and waits for, another transaction's gap or next-key lock.",
      },
      {
        term: "Next-key lock",
        gloss: "A record lock on an index record plus a gap lock on the gap before it.",
      },
      {
        term: "Deadlock",
        gloss:
          "Two transactions each wait for a lock the other holds, so neither can go on. InnoDB rolls one back with ERROR 1213.",
        slug: "deadlock",
      },
      {
        term: "READ COMMITTED",
        gloss:
          "The isolation level at which InnoDB uses no gap locks for searches and index scans. Gap locks remain only for foreign-key and duplicate-key checks.",
        slug: "isolation-levels",
      },
      {
        term: "Predicate lock",
        gloss:
          "The lock PostgreSQL SERIALIZABLE records in pg_locks as SIReadLock. It blocks nothing and plays no part in deadlocks.",
      },
    ],
    chapters: [
      {
        keyword: "Gap lock",
        title: "Lock the gap a missing key would go into",
        scene: SCENES.missingKey,
        body: [
          "A gap is the space between index records, and a **gap lock** keeps other transactions from inserting into it. Even when SELECT ... FOR UPDATE returns 0 rows, InnoDB at REPEATABLE READ locks the gap the key would go into.",
          "This scene was recorded on MySQL 8.4.13 at REPEATABLE READ. __idx_room__ on bookings holds rooms 10, 20 and 30. T1's lock on room = 25 put an X,GAP lock on the gap (20, 30), and T2's INSERT of room 25 waited with an **insert intention lock** (X,GAP,INSERT_INTENTION) until T1 committed. Rooms 15 and 35, in other gaps, did not wait.",
        ],
        note: {
          kind: "limit",
          text: "With no matching row, one gap was locked. But a lookup through a non-unique index or a range makes InnoDB lock the whole index range it scanned. What kind of lock covers that range?",
        },
      },
      {
        keyword: "Next-key lock",
        title: "Lock the scanned range with next-key locks",
        scene: SCENES.indexEqual,
        body: [
          "A **next-key lock** is an index record lock plus a gap lock on the gap before it. At REPEATABLE READ, InnoDB uses next-key locks for searches and index scans, which prevents [phantom rows](phantom-read).",
          "In this scene T1 locks room = 20 through the non-unique idx_room. Record 20 and the gap before it got X, the gap after it X,GAP, and both T2's INSERT of room 15 and T3's of room 25 waited.",
        ],
        note: {
          kind: "limit",
          text: "The locks follow the scanned range. So what happens when no index fits the condition and the scan covers the whole table?",
        },
      },
      {
        keyword: "Next-key lock",
        title: "Without an index the whole table is locked",
        scene: SCENES.noIndex,
        body: [
          "Per the docs, scanning the entire table locks every row and blocks all inserts by other users. This scene is the MySQL 8.4.13 REPEATABLE READ run where T1 locks guest = 'b', a column without an index. Every PRIMARY record and the __supremum__ got X, and every INSERT waited.",
          "At READ COMMITTED the locks on non-matching rows were released after the WHERE was evaluated, leaving only X,REC_NOT_GAP on id 2.",
        ],
        note: {
          kind: "cost",
          text: "Without an index that fits the locking query's condition, every INSERT waits, whatever row it adds. So what happens when two transactions lock the same gap?",
        },
      },
      {
        keyword: "Deadlock",
        title: "Gap locks don't block each other, so deadlocks follow",
        scene: SCENES.deadlock,
        body: [
          "Per the docs there is no difference between shared and exclusive gap locks, and they don't block each other. This scene is the MySQL 8.4.13 REPEATABLE READ run where both transactions check room 25 with FOR UPDATE and then both insert room 25.",
          "Both FOR UPDATEs took X,GAP on the same gap. Then T1's INSERT waited for T2's gap, and when T2 inserted, the two were in a **deadlock** and T2 was rolled back with ERROR 1213 (40001).",
        ],
        note: {
          kind: "limit",
          text: "The two checking transactions hold the same gap and block each other's INSERT. So what if we drop to READ COMMITTED, which uses no gap locks?",
        },
      },
      {
        keyword: "READ COMMITTED",
        title: "READ COMMITTED turns gap locks off and lets duplicates in",
        scene: SCENES.readCommitted,
        body: [
          "**READ COMMITTED** doesn't use gap locks for searches and index scans; they remain only for foreign-key and duplicate-key checks. This scene records the check-then-insert of chapter 4 on MySQL 8.4.13 at READ COMMITTED. No lock was taken, and room 25 went in twice. PostgreSQL did the same.",
        ],
        note: {
          kind: "cost",
          text: "To keep duplicates out, leave it to a unique key. With a unique key, the second INSERT in the recorded run waited with an S,REC_NOT_GAP lock and then failed with 1062, with no deadlock. So how does the order of chapter 1 end on PostgreSQL?",
        },
      },
      {
        keyword: "Predicate lock",
        title: "PostgreSQL has no gap locks",
        scene: SCENES.postgres,
        body: [
          "In PostgreSQL, FOR UPDATE locks only the rows it returned. This scene records the order of chapter 1 on PostgreSQL 17.12 at READ COMMITTED. The INSERT of room 25 after room = 25 FOR UPDATE did not wait, and the same held at REPEATABLE READ.",
          "SERIALIZABLE's **predicate lock** (SIReadLock) blocks nothing. PostgreSQL records what concurrent transactions read, and when the combination can't match any serial order, it fails one transaction with a serialization failure. Because it fails a transaction instead of making it wait, it plays no part in deadlocks, and the application has to retry the failed transaction.",
        ],
      },
    ],
  },
};
