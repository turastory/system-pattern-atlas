import type { RunKey } from "@/entities/pattern/catalog/write-skew/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/write-skew.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 모두 research/verify/write-skew에서 실제 서버로 기록한 실행입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
  readonly scene: RunKey;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  readCommitted: {
    db: "postgresql",
    scenario: "doctors",
    isolation: "READ COMMITTED",
    lockingRead: false,
  },
  snapshot: {
    db: "postgresql",
    scenario: "doctors",
    isolation: "REPEATABLE READ",
    lockingRead: false,
  },
  forUpdate: {
    db: "postgresql",
    scenario: "doctors",
    isolation: "READ COMMITTED",
    lockingRead: true,
  },
  noRowToLock: {
    db: "postgresql",
    scenario: "booking",
    isolation: "READ COMMITTED",
    lockingRead: true,
  },
  gapLock: { db: "mysql", scenario: "booking", isolation: "REPEATABLE READ", lockingRead: true },
  ssi: { db: "postgresql", scenario: "booking", isolation: "SERIALIZABLE", lockingRead: false },
  innodbSerializable: {
    db: "mysql",
    scenario: "doctors",
    isolation: "SERIALIZABLE",
    lockingRead: false,
  },
} as const satisfies Record<string, RunKey>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "쓰기 스큐",
        gloss:
          "두 트랜잭션이 같은 근거를 읽고 서로 다른 행을 고쳐, 함께 지키던 조건을 깨는 일입니다.",
      },
      {
        term: "스냅샷 격리",
        gloss:
          "트랜잭션마다 한 스냅샷을 읽는 격리 수준입니다. PostgreSQL REPEATABLE READ가 이 방식이고, 직렬화 이상을 뺀 현상을 막습니다.",
        slug: "snapshot-isolation",
      },
      {
        term: "FOR UPDATE",
        gloss:
          "SELECT가 읽은 행을 잠그는 절입니다. 같은 행을 잠그려는 다른 트랜잭션은 커밋까지 기다립니다.",
        slug: "pessimistic-locking",
      },
      {
        term: "팬텀",
        gloss: "조건으로 고른 행 집합에 다른 트랜잭션이 넣은 행이 새로 나타나는 일입니다.",
        slug: "phantom-read",
      },
      {
        term: "갭 잠금",
        gloss:
          "InnoDB가 인덱스 레코드 사이의 빈 범위에 거는 잠금입니다. 다른 세션이 그 범위에 행을 넣지 못하게 합니다.",
        slug: "gap-lock",
      },
      {
        term: "SSI",
        gloss:
          "Serializable Snapshot Isolation. 트랜잭션 사이의 읽기/쓰기 의존을 추적해 한쪽을 40001로 되돌립니다.",
        slug: "serializable-snapshot-isolation",
      },
      {
        term: "교착 상태",
        gloss:
          "두 트랜잭션이 서로의 잠금을 기다리는 상태입니다. InnoDB는 이를 감지하면 한 트랜잭션을 되돌립니다.",
        slug: "deadlock",
      },
    ],
    chapters: [
      {
        keyword: "쓰기 스큐",
        title: "같은 근거를 읽고 다른 행 고치기",
        scene: SCENES.readCommitted,
        body: [
          "교대마다 당직 의사가 한 명 이상 있어야 합니다. Alice와 Bob은 각자 당직이 2명 이상일 때만 빠집니다. 두 트랜잭션이 거의 동시에 같은 확인을 통과할 수 있습니다.",
          "T1과 T2가 각각 2명을 읽고 자기 행만 고친 뒤 둘 다 커밋합니다. 같은 행을 고치지 않으므로 서로 막지 않고, 당직은 0명이 됩니다. 이렇게 같은 근거를 읽고 다른 행을 고쳐 조건을 깨는 것이 **쓰기 스큐**입니다. 이 장면은 PostgreSQL 17의 기본 [격리 수준](isolation-levels)인 READ COMMITTED에서 기록한 실행입니다.",
        ],
        note: {
          kind: "limit",
          text: "실행 결과 PostgreSQL 17과 MySQL 8.4 InnoDB 모두 READ COMMITTED와 REPEATABLE READ의 일반 SELECT로는 막지 못했습니다. 그렇다면 REPEATABLE READ는 왜 막지 못할까요?",
        },
      },
      {
        keyword: "스냅샷 격리",
        title: "스냅샷 격리에서도 커밋되는 쓰기 스큐",
        scene: SCENES.snapshot,
        body: [
          "PostgreSQL REPEATABLE READ는 **스냅샷 격리**라, 문서상 직렬화 이상(serialization anomaly)만 막지 못합니다. 쓰기 스큐는 다른 행을 고치므로 같은 행 충돌 오류가 나지 않습니다.",
          "이 장면은 같은 당직 확인을 REPEATABLE READ에서 기록한 실행입니다. 두 트랜잭션 모두 커밋하고 당직은 0명이 됩니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 행을 고치는 [갱신 손실](lost-update)은 PostgreSQL REPEATABLE READ가 직렬화 오류로 막지만, 다른 행을 고치는 쓰기 스큐는 그대로 커밋됩니다. 그렇다면 확인에 쓰는 근거 행을 미리 잠가 두면 어떨까요?",
        },
      },
      {
        keyword: "FOR UPDATE",
        title: "근거 행을 FOR UPDATE로 잠그기",
        scene: SCENES.forUpdate,
        body: [
          "확인하는 SELECT에 **FOR UPDATE**를 붙여 근거 행을 잠급니다. 실행 결과 PostgreSQL READ COMMITTED와 InnoDB 세 수준에서는 T2의 SELECT ... FOR UPDATE가 T1의 커밋까지 기다린 뒤 1명을 읽고 빠지지 않았습니다.",
          "PostgreSQL REPEATABLE READ와 SERIALIZABLE에서는 기다린 끝에 40001, could not serialize access due to concurrent update가 나므로 재시도가 필요합니다.",
        ],
        note: {
          kind: "limit",
          text: "근거 행이 아직 없으면 FOR UPDATE가 잠글 행이 없습니다. 그렇다면 겹치는 예약이 없을 때만 넣는 확인은 어떻게 될까요?",
        },
      },
      {
        keyword: "팬텀",
        title: "잠글 행이 없어 함께 들어가는 두 예약",
        scene: SCENES.noRowToLock,
        body: [
          "같은 방, 같은 시간대 예약은 하나뿐이어야 하고, 각 트랜잭션은 겹치는 예약이 없을 때만 넣습니다. 10:00-11:00 예약 하나가 이미 있습니다. **팬텀**으로 생기는 쓰기 스큐입니다.",
          "실행 결과 PostgreSQL READ COMMITTED, REPEATABLE READ와 InnoDB READ COMMITTED에서는 FOR UPDATE를 붙여도 두 예약이 모두 들어갔습니다. 이 장면은 PostgreSQL READ COMMITTED의 실행입니다.",
        ],
        note: {
          kind: "limit",
          text: "PostgreSQL에서는 아직 없는 행을 FOR UPDATE로 막지 못합니다. InnoDB REPEATABLE READ의 FOR UPDATE는 갭 잠금으로 막습니다. 그렇다면 InnoDB는 아직 없는 행을 어떻게 잠글까요?",
        },
      },
      {
        keyword: "갭 잠금",
        title: "InnoDB의 빈 범위 잠금",
        scene: SCENES.gapLock,
        body: [
          "InnoDB REPEATABLE READ는 FOR UPDATE가 훑은 인덱스 범위에 __next-key 잠금__과 **갭 잠금**을 걸어 다른 세션의 삽입을 막습니다. 같은 방에 다른 시간대 예약이 있으면 T2의 FOR UPDATE가 T1의 커밋까지 기다렸습니다.",
          "빈 테이블에서는 두 FOR UPDATE가 모두 갭 잠금을 잡았고, T1의 INSERT가 T2를 기다리는 동안 T2의 INSERT에서 교착 상태가 나 T2가 ERROR 1213 (40001)로 되돌려졌습니다.",
        ],
        note: {
          kind: "cost",
          text: "잠금 범위는 인덱스와 조건에 따라 다르므로 실제 쿼리로 확인해야 합니다. 그렇다면 잠그지 않고 DB가 위험한 실행을 찾아 되돌리게 할 수는 없을까요?",
        },
      },
      {
        keyword: "SSI",
        title: "PostgreSQL SERIALIZABLE로 한쪽 되돌리기",
        scene: SCENES.ssi,
        body: [
          "PostgreSQL SERIALIZABLE은 **SSI(Serializable Snapshot Isolation)**로 읽기/쓰기 의존을 추적합니다. 이 장면은 회의실 예약을 SERIALIZABLE에서 일반 SELECT로 기록한 실행입니다. T1은 커밋했고, T2의 COMMIT은 잠금 대기 없이 SQLSTATE 40001로 실패했습니다.",
        ],
        note: {
          kind: "cost",
          text: "이상이 없어도 되돌리는 false positive가 있으므로, 40001을 받으면 트랜잭션을 처음부터 다시 실행하는 코드가 반드시 필요합니다. 관련 트랜잭션이 모두 SERIALIZABLE이어야 보호됩니다. 그렇다면 InnoDB의 SERIALIZABLE은 같은 경우를 어떻게 막을까요?",
        },
      },
      {
        keyword: "교착 상태",
        title: "교착 상태로 되돌리는 InnoDB SERIALIZABLE",
        scene: SCENES.innodbSerializable,
        body: [
          "InnoDB SERIALIZABLE은 autocommit이 꺼져 있으면 일반 SELECT를 __SELECT ... FOR SHARE__로 바꿉니다. 실행 결과 두 트랜잭션이 공유 잠금을 잡았고, T1의 UPDATE가 T2를 기다리는 동안 T2의 UPDATE에서 **교착 상태**가 났습니다.",
          "InnoDB는 T2를 ERROR 1213 (40001) Deadlock found when trying to get lock; try restarting transaction으로 되돌렸고, T1의 UPDATE가 진행됐습니다.",
        ],
        note: {
          kind: "cost",
          text: "되돌려진 트랜잭션은 다시 실행해야 합니다. autocommit이 켜져 있으면 SELECT가 따로 한 트랜잭션이라 이 보호가 없습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Write skew",
        gloss:
          "Two transactions read the same facts and change different rows, breaking a rule they were keeping together.",
      },
      {
        term: "Snapshot isolation",
        gloss:
          "An isolation level where each transaction reads one snapshot. PostgreSQL REPEATABLE READ works this way and prevents everything but serialization anomalies.",
        slug: "snapshot-isolation",
      },
      {
        term: "FOR UPDATE",
        gloss:
          "A SELECT clause that locks the rows it reads. Another transaction that tries to lock the same rows waits for the commit.",
        slug: "pessimistic-locking",
      },
      {
        term: "Phantom",
        gloss:
          "A row inserted by another transaction appears in the set of rows a condition selects.",
        slug: "phantom-read",
      },
      {
        term: "Gap lock",
        gloss:
          "An InnoDB lock on the empty range between index records. It keeps other sessions from inserting rows into that range.",
        slug: "gap-lock",
      },
      {
        term: "SSI",
        gloss:
          "Serializable Snapshot Isolation. It tracks read/write dependencies between transactions and rolls one side back with 40001.",
        slug: "serializable-snapshot-isolation",
      },
      {
        term: "Deadlock",
        gloss:
          "Two transactions wait for each other's locks. InnoDB detects it and rolls one transaction back.",
        slug: "deadlock",
      },
    ],
    chapters: [
      {
        keyword: "Write skew",
        title: "Read the same rows, change different ones",
        scene: SCENES.readCommitted,
        body: [
          "At least one doctor must be on call per shift. Alice and Bob each leave only if the read shows two or more on call. Two transactions can pass the same check at almost the same time.",
          "T1 and T2 each read two on call, change only their own row, and both commit. They don't touch the same row, so neither blocks the other, and nobody is left on call. Reading the same facts and changing different rows to break a rule like this is **write skew**. This scene was recorded at READ COMMITTED, the PostgreSQL 17 default [isolation level](isolation-levels).",
        ],
        note: {
          kind: "limit",
          text: "In the recorded runs, a plain SELECT at READ COMMITTED or REPEATABLE READ didn't prevent it on PostgreSQL 17 or on MySQL 8.4 InnoDB. So why doesn't REPEATABLE READ stop it?",
        },
      },
      {
        keyword: "Snapshot isolation",
        title: "Snapshot isolation doesn't stop it either",
        scene: SCENES.snapshot,
        body: [
          "PostgreSQL REPEATABLE READ is **snapshot isolation**; its docs say it prevents everything but serialization anomalies. Write skew changes different rows, so no same-row conflict error comes up.",
          "This scene records the same on-call check at REPEATABLE READ. Both transactions commit and nobody is left on call.",
        ],
        note: {
          kind: "limit",
          text: "PostgreSQL REPEATABLE READ stops a [lost update](lost-update), which changes the same row, with a serialization error, but write skew, which changes different rows, commits. So what if the rows the check rests on were locked first?",
        },
      },
      {
        keyword: "FOR UPDATE",
        title: "Lock the rows with FOR UPDATE",
        scene: SCENES.forUpdate,
        body: [
          "Adding **FOR UPDATE** to the checking SELECT locks the rows it reads. In the recorded runs at PostgreSQL READ COMMITTED and all three InnoDB levels, T2's SELECT ... FOR UPDATE waited for T1's commit, then read one on call and stayed.",
          "At PostgreSQL REPEATABLE READ and SERIALIZABLE the wait ends in 40001, could not serialize access due to concurrent update, so a retry is needed.",
        ],
        note: {
          kind: "limit",
          text: "If the rows the decision rests on don't exist yet, FOR UPDATE has nothing to lock. So what about a check that inserts only when no overlapping booking exists?",
        },
      },
      {
        keyword: "Phantom",
        title: "Nothing to lock, so both insert",
        scene: SCENES.noRowToLock,
        body: [
          "One booking per room and time slot, and each transaction inserts only if no overlapping booking exists. One booking for 10:00-11:00 is already there. This is write skew through a **phantom**.",
          "In the recorded runs at PostgreSQL READ COMMITTED and REPEATABLE READ and at InnoDB READ COMMITTED, both bookings went in even with FOR UPDATE. This scene is the PostgreSQL READ COMMITTED run.",
        ],
        note: {
          kind: "limit",
          text: "On PostgreSQL, FOR UPDATE can't stop a row that doesn't exist yet. On InnoDB, FOR UPDATE at REPEATABLE READ stops it with gap locks. So how does InnoDB lock a row that doesn't exist yet?",
        },
      },
      {
        keyword: "Gap lock",
        title: "InnoDB locks the empty range",
        scene: SCENES.gapLock,
        body: [
          "At InnoDB REPEATABLE READ, FOR UPDATE puts a **gap lock** and __next-key locks__ on the index range it scanned, which blocks inserts from other sessions. With another booking for the same room at a different time, T2's FOR UPDATE waited for T1's commit.",
          "On an empty table both FOR UPDATEs took gap locks; while T1's INSERT waited for T2, T2's INSERT hit a deadlock and T2 was rolled back with ERROR 1213 (40001).",
        ],
        note: {
          kind: "cost",
          text: "The locked range depends on the index and the condition, so check it with the real query. So could the database find a dangerous run and roll it back, without locks?",
        },
      },
      {
        keyword: "SSI",
        title: "PostgreSQL SERIALIZABLE rolls one side back",
        scene: SCENES.ssi,
        body: [
          "PostgreSQL SERIALIZABLE tracks read/write dependencies with **SSI (Serializable Snapshot Isolation)**. This scene records the room booking at SERIALIZABLE with a plain SELECT. T1 committed, and T2's COMMIT failed with SQLSTATE 40001 without waiting for a lock.",
        ],
        note: {
          kind: "cost",
          text: "It also rolls back some transactions that had no anomaly (false positives), so code that reruns the transaction from the start on 40001 is a must. Only transactions that all run at SERIALIZABLE are protected. So how does InnoDB's SERIALIZABLE handle the same case?",
        },
      },
      {
        keyword: "Deadlock",
        title: "InnoDB SERIALIZABLE rolls back through a deadlock",
        scene: SCENES.innodbSerializable,
        body: [
          "With autocommit off, InnoDB SERIALIZABLE turns a plain SELECT into __SELECT ... FOR SHARE__. In the recorded run both transactions took shared locks, and while T1's UPDATE waited for T2, T2's UPDATE hit a **deadlock**.",
          "InnoDB rolled T2 back with ERROR 1213 (40001) Deadlock found when trying to get lock; try restarting transaction, and T1's UPDATE went ahead.",
        ],
        note: {
          kind: "cost",
          text: "The rolled-back transaction has to run again. With autocommit on, the SELECT is a transaction of its own and gets no such protection.",
        },
      },
    ],
  },
};
