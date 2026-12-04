import type { SimulationParams } from "@/entities/pattern/catalog/serializable-snapshot-isolation/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/serializable-snapshot-isolation.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 모두 research/verify/serializable-snapshot-isolation에서 postgres:17.12로 기록한 실행입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const SCENES = {
  snapshot: { transactionIsolation: "REPEATABLE READ", scenario: "write-skew" },
  ssi: { transactionIsolation: "SERIALIZABLE", scenario: "write-skew" },
  retry: { transactionIsolation: "SERIALIZABLE", scenario: "write-skew-retry" },
  readOnly: { transactionIsolation: "SERIALIZABLE", scenario: "read-only-anomaly" },
  deferrable: { transactionIsolation: "SERIALIZABLE", scenario: "read-only-deferrable" },
  seqScan: { transactionIsolation: "SERIALIZABLE", scenario: "disjoint-seqscan" },
  hot: { transactionIsolation: "SERIALIZABLE", scenario: "disjoint-index-hot" },
} as const satisfies Record<string, SimulationParams>;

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
        slug: "write-skew",
      },
      {
        term: "SSI",
        gloss:
          "Serializable Snapshot Isolation. 스냅샷 격리 위에서 동시 트랜잭션 사이의 읽기/쓰기 의존을 추적해, 위험한 구조가 생기면 한 트랜잭션을 40001로 되돌립니다.",
      },
      {
        term: "재시도",
        gloss:
          "40001로 되돌려진 트랜잭션을 SQL을 정하는 로직까지 포함해 처음부터 다시 실행하는 일입니다.",
        slug: "retry",
      },
      {
        term: "읽기 전용 이상",
        gloss:
          "읽기만 하는 트랜잭션이 어떤 직렬 순서와도 맞지 않는 상태를 보는 일입니다. 스냅샷 격리에서 일어납니다.",
      },
      {
        term: "DEFERRABLE",
        gloss:
          "SERIALIZABLE READ ONLY 트랜잭션이 이상이 생길 수 없는 스냅샷을 얻을 때까지 기다리게 하는 PostgreSQL 속성입니다.",
      },
      {
        term: "술어 잠금",
        gloss:
          "SSI가 읽은 데이터에 거는 SIReadLock입니다. 아무것도 막지 않고, 나중의 쓰기가 그 읽기에 영향을 줬는지 판단하는 데만 씁니다.",
      },
      {
        term: "HOT 갱신",
        gloss:
          "인덱스 열을 바꾸지 않고 같은 페이지에 공간이 있을 때, 새 인덱스 항목 없이 행의 새 버전을 같은 힙 페이지에 쓰는 PostgreSQL 갱신입니다.",
      },
    ],
    chapters: [
      {
        keyword: "쓰기 스큐",
        title: "스냅샷 격리에서 함께 커밋되는 두 당직 변경",
        scene: SCENES.snapshot,
        body: [
          "shift 1의 당직 의사는 한 명 이상이어야 합니다. Alice와 Bob은 각자 당직이 2명 이상일 때만 빠집니다.",
          "이 장면은 PostgreSQL 17.12 REPEATABLE READ에서 관찰한 실행입니다. T1과 T2가 각자 2명을 읽고 자기 행만 고친 뒤 둘 다 커밋해 당직이 0명이 됐습니다. 이것이 **쓰기 스큐**입니다. [스냅샷 격리](snapshot-isolation)는 같은 행을 고칠 때만 충돌로 보므로 막지 못합니다.",
        ],
        note: {
          kind: "limit",
          text: "두 트랜잭션은 서로 상대가 고친 행을 읽었지만, 각자의 스냅샷에서는 그 변경이 보이지 않았습니다. 그렇다면 이렇게 서로의 쓰기를 못 본 읽기를 추적하면 어떨까요?",
        },
      },
      {
        keyword: "SSI",
        title: "읽기/쓰기 의존을 추적해 한쪽 되돌리기",
        scene: SCENES.ssi,
        body: [
          "**SSI**(Serializable Snapshot Isolation)는 스냅샷 격리로 실행하면서, 한 트랜잭션이 동시 트랜잭션이 쓴 데이터를 못 보고 읽은 관계(rw-conflict)를 기록합니다. 이 관계 두 개가 이어진 위험한 구조가 생기면 한 트랜잭션을 되돌립니다. Cahill, Röhm, Fekete가 2008년 제시했고 PostgreSQL 9.1부터 SERIALIZABLE이 이 방식입니다.",
          "이 장면은 같은 순서를 PostgreSQL 17.12 SERIALIZABLE에서 관찰한 실행입니다. T1은 커밋했고, T2의 COMMIT이 잠금 대기 없이 40001 could not serialize access due to read/write dependencies among transactions로 실패해 당직 1명이 남았습니다.",
        ],
        note: {
          kind: "cost",
          text: "되돌려진 T2는 실패한 채 끝나므로 애플리케이션이 다시 실행해야 합니다. 그렇다면 다시 실행한 T2는 어떻게 될까요?",
        },
      },
      {
        keyword: "재시도",
        title: "되돌려진 트랜잭션을 처음부터 다시 실행하기",
        scene: SCENES.retry,
        body: [
          "PostgreSQL 문서는 40001을 받으면 SQL과 값을 정하는 로직까지 포함해 트랜잭션 전체를 다시 실행하라고 합니다. DB는 그 로직을 모르므로 자동 **재시도**를 제공하지 않습니다.",
          "이 장면에서 T2는 40001 뒤 T2'로 처음부터 다시 실행됐습니다. T2'는 T1의 커밋이 반영된 새 스냅샷에서 1명을 읽었고, 조건이 거짓이라 UPDATE를 건너뛴 채 커밋했습니다.",
        ],
        note: {
          kind: "limit",
          text: "여기까지는 쓰는 트랜잭션 둘 사이의 의존입니다. 그렇다면 읽기만 하는 트랜잭션은 이 구조와 무관할까요?",
        },
      },
      {
        keyword: "읽기 전용 이상",
        title: "읽기만 하는 트랜잭션이 끼어 생기는 이상",
        scene: SCENES.readOnly,
        body: [
          "Fekete 등의 예시입니다. x = 0, y = 0에서 T1은 y에 20을 넣고, T2는 x에서 10을 빼며 x + y가 음수가 되면 수수료 1을 더 뺍니다. T3는 두 잔액을 읽어 출력하기만 합니다.",
          "REPEATABLE READ의 같은 실행에서는 T3가 x = 0, y = 20을 출력했는데 T2는 수수료를 물어 x = -11로 끝났습니다. 어떤 직렬 순서로도 나올 수 없는 결과이고, 이것이 **읽기 전용 이상**입니다. 이 장면의 SERIALIZABLE 실행에서는 T3가 커밋한 뒤 T2의 UPDATE가 40001로 거부됐습니다.",
        ],
        note: {
          kind: "cost",
          text: "T3는 읽기만 했지만 그 읽기 때문에 T2가 되돌려졌습니다. 그렇다면 리포트가 쓰기 트랜잭션을 되돌리지 않게 할 수는 없을까요?",
        },
      },
      {
        keyword: "DEFERRABLE",
        title: "안전한 스냅샷을 기다렸다가 읽기",
        scene: SCENES.deferrable,
        body: [
          "SERIALIZABLE READ ONLY 트랜잭션에 **DEFERRABLE**을 붙이면 이상이 생길 수 없는 스냅샷을 얻을 때까지 첫 읽기가 기다립니다. 그 뒤에는 직렬화 실패에 휘말리지 않고, 다른 트랜잭션을 되돌리지도 않습니다.",
          "이 장면은 같은 이력에서 T3만 READ ONLY, DEFERRABLE로 바꾼 실행입니다. T3의 SELECT는 T2가 커밋할 때까지 기다린 뒤 x = -11, y = 20을 읽었고, 세 트랜잭션이 모두 커밋했습니다. pg_dump의 --serializable-deferrable 옵션이 이 방식으로 덤프합니다.",
        ],
        note: {
          kind: "cost",
          text: "쓰기 트랜잭션이 진행 중이면 리포트 시작이 정해지지 않은 시간만큼 늦어집니다. 그렇다면 SSI가 이상이 없는데도 되돌리는 경우는 없을까요?",
        },
      },
      {
        keyword: "술어 잠금",
        title: "순차 스캔이 테이블 전체를 잠가 생기는 오탐",
        scene: SCENES.seqScan,
        body: [
          "SSI는 읽은 데이터에 **술어 잠금**(SIReadLock)을 겁니다. 잠금 단위는 쿼리 계획을 따르고, 순차 스캔은 항상 테이블 전체를 잠급니다.",
          "이 장면에서 T1은 shift 1, T2는 shift 2만 읽고 고쳤습니다. 겹치는 데이터가 없어 어느 순서로 실행해도 결과가 같은데, 인덱스가 없어 T1의 읽기는 doctors 테이블 전체에 SIReadLock을 잡았고 T2의 COMMIT은 40001로 실패했습니다. 이상이 없는데도 되돌리는 false positive입니다.",
        ],
        note: {
          kind: "limit",
          text: "잠금이 굵을수록 관계없는 트랜잭션끼리 충돌로 잡힙니다. 그렇다면 인덱스로 필요한 행만 읽으면 어떨까요?",
        },
      },
      {
        keyword: "HOT 갱신",
        title: "인덱스로 읽고 갱신을 같은 페이지에 두기",
        scene: SCENES.hot,
        body: [
          "shift_id에 인덱스를 만들자 T1의 SIReadLock은 인덱스 페이지 하나와 행 두 개로 줄었습니다. 그래도 같은 실행에서 T2는 40001로 실패했습니다. 이때 Dave의 새 버전은 다른 힙 페이지로 옮겨졌고 HOT 갱신은 0건이었습니다.",
          "fillfactor를 50으로 두자 Dave의 새 버전이 같은 페이지에 남는 **HOT 갱신**이 됐고, 이 장면처럼 T1과 T2가 모두 커밋했습니다. HOT 갱신은 새 인덱스 항목을 만들지 않습니다.",
        ],
        note: {
          kind: "cost",
          text: "오탐을 줄이려면 쿼리 계획과 저장 방식까지 확인해야 합니다. PostgreSQL 문서는 인덱스 스캔을 유도하고, 잠금 테이블이 모자라 잠금이 굵어지면 max_pred_locks_per_transaction 같은 값을 늘리라고 권합니다.",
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
        slug: "write-skew",
      },
      {
        term: "SSI",
        gloss:
          "Serializable Snapshot Isolation. It runs snapshot isolation, tracks read/write dependencies between concurrent transactions, and rolls one back with 40001 when a dangerous structure forms.",
      },
      {
        term: "Retry",
        gloss:
          "Running a transaction rolled back with 40001 again from the start, including the logic that decides which SQL to issue.",
        slug: "retry",
      },
      {
        term: "Read-only anomaly",
        gloss:
          "A transaction that only reads sees a state no serial order could produce. It happens under snapshot isolation.",
      },
      {
        term: "DEFERRABLE",
        gloss:
          "A PostgreSQL property that makes a SERIALIZABLE READ ONLY transaction wait until it can get a snapshot free of anomalies.",
      },
      {
        term: "Predicate lock",
        gloss:
          "The SIReadLock SSI puts on data it read. It blocks nothing and only tells whether a later write affected that read.",
      },
      {
        term: "HOT update",
        gloss:
          "A PostgreSQL update that writes the new row version on the same heap page without new index entries, possible when no indexed column changes and the page has room.",
      },
    ],
    chapters: [
      {
        keyword: "Write skew",
        title: "Two on-call changes commit under snapshot isolation",
        scene: SCENES.snapshot,
        body: [
          "Shift 1 needs at least one doctor on call. Alice and Bob each leave only if the read shows two or more on call.",
          "This scene was observed on PostgreSQL 17.12 REPEATABLE READ. T1 and T2 each read two on call, changed only their own row, and both committed, leaving nobody on call. This is **write skew**. [Snapshot isolation](snapshot-isolation) treats only writes to the same row as a conflict, so it lets this through.",
        ],
        note: {
          kind: "limit",
          text: "Each transaction read a row the other one changed, but its snapshot didn't show that change. So what if the database tracked reads that missed each other's writes?",
        },
      },
      {
        keyword: "SSI",
        title: "Track read/write dependencies and roll one back",
        scene: SCENES.ssi,
        body: [
          "**SSI** (Serializable Snapshot Isolation) runs snapshot isolation and records when a transaction reads data a concurrent transaction wrote without seeing that write (an rw-conflict). When two such edges in a row form a dangerous structure, it rolls a transaction back. Cahill, Röhm and Fekete proposed it in 2008, and PostgreSQL SERIALIZABLE has worked this way since 9.1.",
          "This scene is the same order observed on PostgreSQL 17.12 SERIALIZABLE. T1 committed, and T2's COMMIT failed without any lock wait with 40001 could not serialize access due to read/write dependencies among transactions, so one doctor stayed on call.",
        ],
        note: {
          kind: "cost",
          text: "T2 ends in failure, so the application has to run it again. So what happens when T2 runs again?",
        },
      },
      {
        keyword: "Retry",
        title: "Run the rolled-back transaction again from the start",
        scene: SCENES.retry,
        body: [
          "The PostgreSQL docs say to retry the complete transaction on 40001, including the logic that decides which SQL and values to use. The database doesn't know that logic, so it offers no automatic **retry**.",
          "In this scene T2 ran again from the start as T2' after the 40001. T2' read one on call from a new snapshot that included T1's commit, skipped the UPDATE because the condition was false, and committed.",
        ],
        note: {
          kind: "limit",
          text: "So far the dependencies are between two writing transactions. So is a transaction that only reads out of this picture?",
        },
      },
      {
        keyword: "Read-only anomaly",
        title: "A reader in the middle makes an anomaly",
        scene: SCENES.readOnly,
        body: [
          "This is the example of Fekete et al. With x = 0 and y = 0, T1 deposits 20 into y, and T2 withdraws 10 from x and takes a penalty of 1 more if x + y would go negative. T3 only reads and prints both balances.",
          "In the same run at REPEATABLE READ, T3 printed x = 0, y = 20, yet T2 paid the penalty and x ended at -11. No serial order can produce that, and this is a **read-only anomaly**. In this scene's SERIALIZABLE run, T2's UPDATE was rejected with 40001 after T3 committed.",
        ],
        note: {
          kind: "cost",
          text: "T3 only read, but its read got T2 rolled back. So could a report avoid rolling back writers?",
        },
      },
      {
        keyword: "DEFERRABLE",
        title: "Wait for a safe snapshot, then read",
        scene: SCENES.deferrable,
        body: [
          "With **DEFERRABLE**, a SERIALIZABLE READ ONLY transaction's first read waits until it can get a snapshot where no anomaly can happen. After that it can't be caught in a serialization failure, and it rolls nobody back.",
          "This scene is the same history with only T3 changed to READ ONLY, DEFERRABLE. T3's SELECT waited until T2 committed, then read x = -11, y = 20, and all three transactions committed. pg_dump's --serializable-deferrable option dumps this way.",
        ],
        note: {
          kind: "cost",
          text: "While writers are running, the report's start can be delayed for an indeterminate time. So does SSI ever roll back when there's no anomaly at all?",
        },
      },
      {
        keyword: "Predicate lock",
        title: "A sequential scan locks the whole table: a false positive",
        scene: SCENES.seqScan,
        body: [
          "SSI puts a **predicate lock** (SIReadLock) on the data it reads. The lock granularity follows the query plan, and a sequential scan always locks the whole table.",
          "In this scene T1 reads and changes only shift 1, T2 only shift 2. Nothing overlaps, so any order gives the same result, but without an index T1's read took an SIReadLock on the whole doctors table and T2's COMMIT failed with 40001. That is a false positive: a rollback with no anomaly.",
        ],
        note: {
          kind: "limit",
          text: "The coarser the locks, the more unrelated transactions look like conflicts. So what if an index read only the rows needed?",
        },
      },
      {
        keyword: "HOT update",
        title: "Read through an index, keep updates on the page",
        scene: SCENES.hot,
        body: [
          "With an index on shift_id, T1's SIReadLocks shrank to one index page and two rows. In that run T2 still failed with 40001. Dave's new row version had moved to another heap page, and the table counted zero HOT updates.",
          "With fillfactor 50, Dave's new version stayed on its page as a **HOT update**, and T1 and T2 both committed, as in this scene. A HOT update adds no new index entry.",
        ],
        note: {
          kind: "cost",
          text: "Cutting false positives means checking the query plan and the storage layout. The PostgreSQL docs suggest encouraging index scans, and raising settings such as max_pred_locks_per_transaction when a short lock table makes locks coarser.",
        },
      },
    ],
  },
};
