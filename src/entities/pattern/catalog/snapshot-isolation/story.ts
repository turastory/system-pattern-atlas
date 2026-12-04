import type { SimulationParams } from "@/entities/pattern/catalog/snapshot-isolation/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/snapshot-isolation.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 research/verify/snapshot-isolation/results.tsv에 기록한 실제 실행을 재생합니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  perStatement: {
    db: "postgresql",
    transactionIsolation: "READ COMMITTED",
    scenario: "snapshot-start",
  },
  snapshot: {
    db: "postgresql",
    transactionIsolation: "REPEATABLE READ",
    scenario: "snapshot-start",
  },
  firstUpdater: {
    db: "postgresql",
    transactionIsolation: "REPEATABLE READ",
    scenario: "update-conflict-commit",
  },
  innodb: {
    db: "mysql",
    transactionIsolation: "REPEATABLE READ",
    scenario: "update-conflict-commit",
  },
  readOnly: {
    db: "postgresql",
    transactionIsolation: "REPEATABLE READ",
    scenario: "read-only-anomaly",
  },
  ssi: { db: "postgresql", transactionIsolation: "SERIALIZABLE", scenario: "read-only-anomaly" },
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
          "한 트랜잭션의 두 읽기 사이에 다른 트랜잭션이 커밋해, 서로 맞아야 할 값이 한쪽 쿼리에만 반영되는 이상입니다.",
        slug: "read-skew",
      },
      {
        term: "스냅샷 격리",
        gloss: "트랜잭션이 시작 시점에 커밋된 데이터의 스냅샷 하나를 끝까지 읽는 방식입니다.",
      },
      {
        term: "first-committer-wins",
        gloss:
          "실행 구간에 커밋한 다른 트랜잭션과 같은 데이터를 썼다면 커밋하지 못하게 하는 스냅샷 격리의 규칙입니다.",
      },
      {
        term: "갱신 손실",
        gloss: "두 트랜잭션이 같은 행을 읽고 고쳐 둘 다 커밋해, 한쪽의 갱신이 사라지는 이상입니다.",
        slug: "lost-update",
      },
      {
        term: "읽기 전용 이상",
        gloss:
          "스냅샷 격리에서 읽기만 하는 트랜잭션이 어떤 직렬 순서와도 맞지 않는 상태를 보는 이상입니다.",
      },
      {
        term: "SSI",
        gloss:
          "스냅샷 격리 위에서 두 개의 연속된 읽기/쓰기 의존을 찾아 한 트랜잭션을 되돌리는 방식입니다. PostgreSQL SERIALIZABLE이 이 방식입니다.",
        slug: "serializable-snapshot-isolation",
      },
    ],
    chapters: [
      {
        keyword: "읽기 스큐",
        title: "문장마다 최신 커밋 읽기",
        scene: SCENES.perStatement,
        body: [
          "이 장면은 PostgreSQL 17.12 READ COMMITTED에서 관찰한 실행입니다.",
          "T1이 BEGIN한 뒤 T2가 x를 11로 고쳐 커밋했고, T1의 첫 읽기는 11이었습니다. 그 뒤 T3가 12를 커밋하자 T1의 두 번째 읽기는 12였습니다.",
        ],
        note: {
          kind: "limit",
          text: "한 트랜잭션의 두 읽기가 다른 값을 봅니다. 합계와 상세를 따로 읽는 리포트라면 중간에 커밋된 이체가 한쪽 쿼리에만 보일 수 있습니다. 이것이 **읽기 스큐**입니다. 그렇다면 트랜잭션이 처음부터 끝까지 한 시점의 데이터만 읽게 하면 어떨까요?",
        },
      },
      {
        keyword: "스냅샷 격리",
        title: "스냅샷 하나를 끝까지 읽기",
        scene: SCENES.snapshot,
        body: [
          "Berenson 등은 1995년 **스냅샷 격리**를 정의했습니다. 트랜잭션은 시작 시점에 커밋된 데이터의 스냅샷을 읽습니다. 장면에서 레인을 감싼 띠가 각 트랜잭션이 스냅샷으로 읽는 구간입니다.",
          "PostgreSQL REPEATABLE READ는 스냅샷 격리로 구현됐고, 스냅샷은 BEGIN이 아니라 첫 문장에서 잡힙니다. 이 장면은 PostgreSQL 17.12 REPEATABLE READ에서 관찰한 실행입니다. T1은 BEGIN과 첫 읽기 사이에 커밋된 11을 읽었고, 첫 읽기 뒤에 커밋된 12는 끝까지 보지 않았습니다.",
          "MySQL 8.4.13 InnoDB REPEATABLE READ도 같았습니다. InnoDB는 첫 일반 읽기에서 스냅샷을 만들고, 시작 시점에 고정하려면 __START TRANSACTION WITH CONSISTENT SNAPSHOT__을 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "두 트랜잭션이 같은 행을 읽고 고치면 각자 같은 옛 값에서 계산합니다. 그렇다면 두 트랜잭션이 모두 커밋해도 될까요?",
        },
      },
      {
        keyword: "first-committer-wins",
        title: "같은 행은 먼저 고친 쪽만 커밋하기",
        scene: SCENES.firstUpdater,
        body: [
          "같은 논문은 실행 구간에 커밋한 다른 트랜잭션과 같은 데이터를 썼다면 커밋하지 못하게 하고, 이를 **first-committer-wins**라고 불렀습니다. 이 규칙이 갱신 손실을 막습니다. Fekete 등은 2004년 Oracle이 이를 갱신 때 검사한다고 설명하고 first-updater-wins라고 불렀습니다.",
          "PostgreSQL에서는 늦게 고친 쪽이 먼저 고친 트랜잭션이 끝날 때까지 기다립니다. 이 장면은 PostgreSQL 17.12 REPEATABLE READ에서 관찰한 실행입니다. 둘 다 10을 읽었고, T2의 쓰기는 T1이 커밋하자 40001 could not serialize access due to concurrent update로 되돌려졌습니다.",
          "먼저 고친 쪽이 롤백한 실행에서는 기다리던 쓰기가 진행됐고, 이미 커밋된 뒤 고치려 한 실행에서는 기다림 없이 바로 실패했습니다.",
        ],
        note: {
          kind: "cost",
          text: "값을 계산하지 않는 UPDATE ... SET v = v + 1도 40001로 거부됐으므로, 이 수준의 쓰기 트랜잭션에는 모두 재시도 코드가 필요합니다. 그렇다면 MySQL InnoDB의 REPEATABLE READ도 같은 행 쓰기를 이렇게 검사할까요?",
        },
      },
      {
        keyword: "갱신 손실",
        title: "스냅샷 격리가 아닌 InnoDB REPEATABLE READ",
        scene: SCENES.innodb,
        body: [
          "InnoDB의 UPDATE와 잠금 읽기는 최신 커밋 행에 작동하고, 동시 갱신을 쓰기 충돌 오류로 거부하지 않습니다. 이 장면은 같은 순서를 MySQL 8.4.13 REPEATABLE READ에서 관찰한 실행입니다. T2는 T1의 커밋을 기다린 뒤 11을 썼고, 둘 다 커밋해 갱신 하나가 사라졌습니다. 이것이 **갱신 손실**입니다.",
          "v = v + 1로 고친 실행에서는 T2가 10을 읽었지만 쓰기 뒤에는 12를 봤습니다. 같은 트랜잭션 안에서도 스냅샷과 최신 행이 섞입니다. InnoDB에서 읽고 고치는 코드는 SELECT ... FOR UPDATE로 먼저 잠급니다([비관적 잠금](pessimistic-locking)).",
        ],
        note: {
          kind: "limit",
          text: "PostgreSQL처럼 같은 행 쓰기를 검사해도, 두 DB의 REPEATABLE READ 모두에서 일어나는 이상이 남습니다. 그렇다면 서로 다른 행을 쓰는 두 트랜잭션 사이에 읽기만 하는 트랜잭션이 끼면 어떻게 될까요?",
        },
      },
      {
        keyword: "읽기 전용 이상",
        title: "읽기만 하는 트랜잭션이 보는 직렬화되지 않는 결과",
        scene: SCENES.readOnly,
        body: [
          "Fekete 등의 예시입니다. x = 0, y = 0에서 T1은 y에 20을 넣고, T2는 x에서 10을 빼며 x + y가 음수가 되면 수수료 1을 더 뺍니다. T3는 두 잔액을 읽기만 합니다.",
          "이 장면은 PostgreSQL 17.12 REPEATABLE READ에서 관찰한 실행입니다. T3는 예금 20만 반영된 x = 0, y = 20을 출력했는데, T2는 수수료를 물어 x = -11로 끝났습니다. MySQL 8.4.13 REPEATABLE READ에서도 같았습니다.",
          "이 이력은 어떤 직렬 실행에서도 나올 수 없고, T3가 없으면 T1과 T2는 항상 직렬화됩니다. T1은 y를, T2는 x를 써서 같은 행 쓰기 충돌도 없습니다. 이렇게 읽기만 하는 트랜잭션이 직렬 순서와 맞지 않는 상태를 보는 것을 **읽기 전용 이상**이라고 합니다.",
        ],
        note: {
          kind: "limit",
          text: "스냅샷 격리에서는 읽기만 하는 트랜잭션도 어떤 직렬 순서와도 맞지 않는 상태를 볼 수 있습니다. 그렇다면 같은 행 충돌이 없는 이런 이력은 어떻게 잡아낼까요?",
        },
      },
      {
        keyword: "SSI",
        title: "SERIALIZABLE에서 위험한 의존을 찾아 되돌리기",
        scene: SCENES.ssi,
        body: [
          "Cahill, Röhm, Fekete는 2008년 스냅샷 격리 위에서 두 개의 연속된 읽기/쓰기 의존을 찾아 한 트랜잭션을 되돌리는 **SSI**(직렬화 가능 스냅샷 격리)를 제시했습니다. PostgreSQL 9.1이 이를 SERIALIZABLE로 처음 제품에 넣었습니다.",
          "이 장면은 같은 이력을 PostgreSQL 17.12 SERIALIZABLE에서 관찰한 실행입니다. T2의 쓰기가 40001 read/write dependencies로 거부됐습니다. MySQL 8.4.13 InnoDB SERIALIZABLE은 T3의 읽기를 [교착 상태](deadlock)(ERROR 1213)로 되돌렸습니다.",
          "읽기 전용 리포트는 PostgreSQL에서 __SERIALIZABLE READ ONLY DEFERRABLE__로 읽습니다. 스냅샷을 얻을 때 기다릴 수 있지만, 그 뒤에는 직렬화 실패 없이 실행됩니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Read skew",
        gloss:
          "Another transaction commits between two reads of one transaction, so values that must agree are reflected in only one of the queries.",
        slug: "read-skew",
      },
      {
        term: "Snapshot isolation",
        gloss:
          "A transaction reads one snapshot of the data committed when it started, all the way to the end.",
      },
      {
        term: "First-committer-wins",
        gloss:
          "The snapshot isolation rule that a transaction can't commit if a transaction that committed during its run wrote the same data.",
      },
      {
        term: "Lost update",
        gloss:
          "Two transactions read and change the same row and both commit, so one of the updates disappears.",
        slug: "lost-update",
      },
      {
        term: "Read-only anomaly",
        gloss:
          "Under snapshot isolation, a transaction that only reads sees a state that matches no serial order.",
      },
      {
        term: "SSI",
        gloss:
          "Finds two consecutive read/write dependencies on top of snapshot isolation and rolls one transaction back. PostgreSQL SERIALIZABLE works this way.",
        slug: "serializable-snapshot-isolation",
      },
    ],
    chapters: [
      {
        keyword: "Read skew",
        title: "Each statement reads the latest commit",
        scene: SCENES.perStatement,
        body: [
          "This scene is a run observed on PostgreSQL 17.12 at READ COMMITTED.",
          "After T1's BEGIN, T2 set x to 11 and committed, and T1's first read returned 11. Then T3 committed 12, and T1's second read returned 12.",
        ],
        note: {
          kind: "limit",
          text: "Two reads in one transaction see different values. In a report that reads totals and details separately, a transfer committed in between can show up in only one of the queries. This is **read skew**. So what if a transaction read the data as of one point in time, from start to end?",
        },
      },
      {
        keyword: "Snapshot isolation",
        title: "Read one snapshot to the end",
        scene: SCENES.snapshot,
        body: [
          "Berenson et al. defined **snapshot isolation** in 1995: a transaction reads a snapshot of the data committed when it started. In the scene, the band around a lane is where that transaction reads from its snapshot.",
          "PostgreSQL implements REPEATABLE READ as snapshot isolation, and takes the snapshot at the first statement, not at BEGIN. This scene is a run observed on PostgreSQL 17.12 at REPEATABLE READ. T1 read 11, committed between its BEGIN and its first read, and never saw 12, committed after that read.",
          "MySQL 8.4.13 InnoDB at REPEATABLE READ behaved the same. InnoDB takes the snapshot at the first plain read; to fix it at the start, use __START TRANSACTION WITH CONSISTENT SNAPSHOT__.",
        ],
        note: {
          kind: "limit",
          text: "When two transactions read and change the same row, each computes from the same old value. So should both of them be allowed to commit?",
        },
      },
      {
        keyword: "First-committer-wins",
        title: "On the same row the first writer wins",
        scene: SCENES.firstUpdater,
        body: [
          "The same paper lets a transaction commit only if no transaction that committed during its run wrote the same data, and called this **first-committer-wins**. The rule prevents lost updates. Fekete et al. explained in 2004 that Oracle checks it at update time, and called it first-updater-wins.",
          "In PostgreSQL the later writer waits until the first one ends. This scene is a run observed on PostgreSQL 17.12 at REPEATABLE READ. Both read 10, and once T1 committed, T2's write was rolled back with 40001 could not serialize access due to concurrent update.",
          "In the run where the first writer rolled back, the waiting write went on; in the run where the first writer had already committed, the write failed at once without waiting.",
        ],
        note: {
          kind: "cost",
          text: "Even UPDATE ... SET v = v + 1, which computes nothing from the snapshot, was rejected with 40001, so every writing transaction at this level needs retry code. So does REPEATABLE READ in MySQL InnoDB check same-row writes like this too?",
        },
      },
      {
        keyword: "Lost update",
        title: "InnoDB REPEATABLE READ is not snapshot isolation",
        scene: SCENES.innodb,
        body: [
          "InnoDB's UPDATE and locking reads work on the latest committed rows and don't reject concurrent updates as write conflicts. This scene is the same order observed on MySQL 8.4.13 at REPEATABLE READ. T2 waited for T1's commit, then wrote 11; both committed and one update disappeared. This is a **lost update**.",
          "In the run that wrote v = v + 1, T2 read 10 but saw 12 after its write. Snapshot and latest rows mix inside one transaction. In InnoDB, code that reads and then changes a row locks it first with SELECT ... FOR UPDATE ([pessimistic locking](pessimistic-locking)).",
        ],
        note: {
          kind: "limit",
          text: "Even with PostgreSQL's same-row write check, one anomaly still happens at REPEATABLE READ in both databases. So what happens when a transaction that only reads runs between two transactions that write different rows?",
        },
      },
      {
        keyword: "Read-only anomaly",
        title: "Reading alone can see a non-serializable result",
        scene: SCENES.readOnly,
        body: [
          "This is Fekete et al.'s example. From x = 0, y = 0, T1 deposits 20 into y, and T2 withdraws 10 from x and takes a fee of 1 more if x + y goes negative. T3 only reads both balances.",
          "This scene is a run observed on PostgreSQL 17.12 at REPEATABLE READ. T3 printed x = 0, y = 20, with only the deposit, while T2 paid the fee and x ended at -11. MySQL 8.4.13 at REPEATABLE READ gave the same.",
          "No serial execution can produce this history, and without T3, T1 and T2 always serialize. T1 writes y and T2 writes x, so there is no same-row write conflict either. A transaction that only reads and still sees a state out of any serial order like this is a **read-only anomaly**.",
        ],
        note: {
          kind: "limit",
          text: "Under snapshot isolation even a read-only transaction can see a state that matches no serial order. So how can a history with no same-row conflict be caught?",
        },
      },
      {
        keyword: "SSI",
        title: "SERIALIZABLE finds dangerous dependencies and rolls back",
        scene: SCENES.ssi,
        body: [
          "In 2008 Cahill, Röhm and Fekete presented **SSI** (Serializable Snapshot Isolation), which runs on snapshot isolation, finds two consecutive read/write dependencies and rolls one transaction back. PostgreSQL 9.1 was the first product to ship it, as SERIALIZABLE.",
          "This scene is the same history observed on PostgreSQL 17.12 at SERIALIZABLE. T2's write was rejected with 40001 read/write dependencies. MySQL 8.4.13 InnoDB at SERIALIZABLE rolled T3's read back with a [deadlock](deadlock) (ERROR 1213).",
          "In PostgreSQL a read-only report reads with __SERIALIZABLE READ ONLY DEFERRABLE__. It may wait while taking its snapshot, and after that it runs with no risk of serialization failure.",
        ],
      },
    ],
  },
};
